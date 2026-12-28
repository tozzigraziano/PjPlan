// Protocollo a file con l'agente di aggiornamento dell'host (cartella condivisa UPDATER_DIR).
// L'app non ha mai accesso a docker: scrive request.json e history.jsonl, legge status.json, agent.json e update.log.
// Ogni file puo' mancare o essere corrotto: le letture non lanciano mai.
import { randomUUID } from 'node:crypto';
import { appendFile, open, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { conflict } from '../lib/errors';
import { logger } from '../lib/logger';

export const REQUEST_FILE = 'request.json';
export const STATUS_FILE = 'status.json';
export const AGENT_FILE = 'agent.json';
export const LOG_FILE = 'update.log';
export const HISTORY_FILE = 'history.jsonl';

export const AGENT_ALIVE_MS = 60_000;
/** Una richiesta mai presa in carico o un "running" senza aggiornamenti oltre queste soglie non bloccano piu' nuove richieste. */
export const STALE_REQUEST_MS = 10 * 60_000;
export const STALE_RUNNING_MS = 60 * 60_000;
export const LOG_TAIL_LINES = 50;
const LOG_TAIL_BYTES = 64 * 1024;
const MAX_LINE = 500;

export type UpdateState = 'idle' | 'running' | 'ok' | 'failed' | 'unknown';
const STATES = new Set(['running', 'ok', 'failed']);
const STEPS = new Set(['backup', 'download', 'pull', 'restart', 'health', 'rollback', 'done']);

export interface UpdateStatus {
  id: string | null;
  state: UpdateState;
  step: string | null;
  message: string | null;
  from_version: string | null;
  to_version: string | null;
  started_at: string | null;
  finished_at: string | null;
  rolled_back: boolean;
}

export interface AgentInfo {
  alive: boolean;
  last_seen: string | null;
  agent_version: string | null;
  platform: string | null;
}

export interface PendingRequest {
  id: string;
  target_version: string;
  from_version: string | null;
  requested_by: string | null;
  requested_at: string | null;
}

const EMPTY_STATUS: UpdateStatus = {
  id: null,
  state: 'idle',
  step: null,
  message: null,
  from_version: null,
  to_version: null,
  started_at: null,
  finished_at: null,
  rolled_back: false,
};

const CONTROL_CHARS = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g;
const ANSI_SEQUENCE = /\u001b\[[0-9;?]*[ -/]*[@-~]/g;

/** Toglie sequenze ANSI e caratteri di controllo e limita la lunghezza (testo scritto da un processo esterno). */
export function cleanLine(line: string, max = MAX_LINE): string {
  return line.replace(ANSI_SEQUENCE, '').replace(/\t/g, ' ').replace(CONTROL_CHARS, '').trimEnd().slice(0, max);
}

const text = (value: unknown, max = MAX_LINE): string | null =>
  typeof value === 'string' && value.trim() !== '' ? cleanLine(value, max) : null;

const isoOrNull = (value: unknown): string | null =>
  typeof value === 'string' && !Number.isNaN(Date.parse(value)) ? value : null;

async function readJson(file: string): Promise<{ missing: boolean; value: unknown }> {
  let raw: string;
  try {
    raw = await readFile(file, 'utf8');
  } catch (error) {
    return { missing: (error as NodeJS.ErrnoException).code === 'ENOENT', value: undefined };
  }
  try {
    return { missing: false, value: JSON.parse(raw.replace(/^\uFEFF/, '')) as unknown };
  } catch {
    return { missing: false, value: undefined };
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Stato dell'ultimo aggiornamento: idle se status.json manca, unknown se e' illeggibile. */
export async function readStatus(dir: string): Promise<UpdateStatus> {
  const { missing, value } = await readJson(path.join(dir, STATUS_FILE));
  if (missing) return { ...EMPTY_STATUS };
  if (!isRecord(value) || typeof value.state !== 'string' || !STATES.has(value.state)) {
    return { ...EMPTY_STATUS, state: 'unknown', message: 'The updater status file is not readable' };
  }
  return {
    id: text(value.id, 100),
    state: value.state as UpdateState,
    step: typeof value.step === 'string' && STEPS.has(value.step) ? value.step : null,
    message: text(value.message),
    from_version: text(value.from_version, 100),
    to_version: text(value.to_version, 100),
    started_at: isoOrNull(value.started_at),
    finished_at: isoOrNull(value.finished_at),
    rolled_back: value.rolled_back === true,
  };
}

/** Heartbeat dell'agente: null se agent.json manca o e' illeggibile; "vivo" se last_seen e' entro 60 s. */
export async function readAgent(dir: string, now = Date.now()): Promise<AgentInfo | null> {
  const { value } = await readJson(path.join(dir, AGENT_FILE));
  if (!isRecord(value)) return null;
  const lastSeen = isoOrNull(value.last_seen);
  const age = lastSeen ? now - Date.parse(lastSeen) : Number.POSITIVE_INFINITY;
  return {
    alive: Math.abs(age) <= AGENT_ALIVE_MS,
    last_seen: lastSeen,
    agent_version: text(value.agent_version, 50),
    platform: text(value.platform, 50),
  };
}

/** Richiesta scritta dall'app e non ancora presa in carico dall'agente (request.json presente e valido). */
export async function readPendingRequest(dir: string): Promise<PendingRequest | null> {
  const { value } = await readJson(path.join(dir, REQUEST_FILE));
  if (!isRecord(value) || typeof value.id !== 'string' || typeof value.target_version !== 'string') return null;
  return {
    id: cleanLine(value.id, 100),
    target_version: cleanLine(value.target_version, 100),
    from_version: text(value.from_version, 100),
    requested_by: text(value.requested_by, 254),
    requested_at: isoOrNull(value.requested_at),
  };
}

/** Ultime righe di update.log, ripulite da caratteri di controllo. */
export async function readLogTail(dir: string, maxLines = LOG_TAIL_LINES): Promise<string[]> {
  try {
    const handle = await open(path.join(dir, LOG_FILE), 'r');
    try {
      const { size } = await handle.stat();
      const length = Math.min(size, LOG_TAIL_BYTES);
      const buffer = Buffer.alloc(length);
      await handle.read(buffer, 0, length, size - length);
      const lines = buffer.toString('utf8').split(/\r\n|\r|\n/);
      // se la lettura parte a meta' file la prima riga puo' essere troncata
      if (size > length) lines.shift();
      return lines.map((line) => cleanLine(line)).filter((line) => line !== '').slice(-maxLines);
    } finally {
      await handle.close();
    }
  } catch {
    return [];
  }
}

async function atomicWriteJson(file: string, data: unknown): Promise<void> {
  const tmp = `${file}.${process.pid}.${randomUUID()}.tmp`;
  try {
    await writeFile(tmp, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
    await rename(tmp, file);
  } catch (error) {
    await rm(tmp, { force: true }).catch(() => undefined);
    throw error;
  }
}

export interface UpdateInProgress {
  inProgress: boolean;
  pending: PendingRequest | null;
}

/** Un aggiornamento e' in corso se c'e' una richiesta non ancora presa in carico o lo stato e' "running" (entro le soglie). */
export async function getProgress(dir: string, now = Date.now()): Promise<UpdateInProgress & { status: UpdateStatus }> {
  const [pending, status] = await Promise.all([readPendingRequest(dir), readStatus(dir)]);
  let pendingActive = pending;
  if (pending) {
    const requestedAt = pending.requested_at ? Date.parse(pending.requested_at) : NaN;
    let reference = requestedAt;
    if (Number.isNaN(reference)) {
      reference = await stat(path.join(dir, REQUEST_FILE)).then((s) => s.mtimeMs, () => 0);
    }
    if (now - reference > STALE_REQUEST_MS) pendingActive = null;
  }
  const startedAt = status.started_at ? Date.parse(status.started_at) : NaN;
  const runningActive =
    status.state === 'running' && (Number.isNaN(startedAt) || now - startedAt <= STALE_RUNNING_MS);
  return { inProgress: pendingActive !== null || runningActive, pending, status };
}

export async function appendHistory(dir: string, entry: Record<string, unknown>): Promise<void> {
  try {
    await appendFile(path.join(dir, HISTORY_FILE), `${JSON.stringify(entry)}\n`, 'utf8');
  } catch (error) {
    logger.warn('Cannot append to the update history', { error: error instanceof Error ? error.message : String(error) });
  }
}

// Protegge la finestra tra la verifica e la scrittura di request.json da richieste concorrenti nello stesso processo
const locked = new Set<string>();

export interface StartUpdateInput {
  dir: string;
  targetVersion: string;
  fromVersion: string;
  requestedBy: string;
  now?: () => number;
}

/**
 * Scrive request.json (atomico) dopo aver verificato che l'agente sia vivo e che nessun aggiornamento sia in corso.
 * Errori: 409 UPDATER_UNAVAILABLE, 409 UPDATE_IN_PROGRESS.
 */
export async function startUpdate(input: StartUpdateInput): Promise<{ id: string; target_version: string }> {
  const now = input.now ?? Date.now;
  const key = path.resolve(input.dir);
  if (locked.has(key)) throw conflict('An update is already in progress', 'UPDATE_IN_PROGRESS');
  locked.add(key);
  try {
    const agent = await readAgent(input.dir, now());
    if (!agent?.alive) throw conflict('The update agent is not running', 'UPDATER_UNAVAILABLE');
    if ((await getProgress(input.dir, now())).inProgress) {
      throw conflict('An update is already in progress', 'UPDATE_IN_PROGRESS');
    }

    const id = randomUUID();
    const at = new Date(now()).toISOString();
    try {
      await atomicWriteJson(path.join(input.dir, REQUEST_FILE), {
        id,
        target_version: input.targetVersion,
        from_version: input.fromVersion,
        requested_by: input.requestedBy,
        requested_at: at,
      });
    } catch (error) {
      logger.error('Cannot write the update request', { error: error instanceof Error ? error.message : String(error) });
      throw conflict('The update request could not be written to the updater folder', 'UPDATER_UNAVAILABLE');
    }
    await appendHistory(input.dir, {
      event: 'requested',
      id,
      from_version: input.fromVersion,
      to_version: input.targetVersion,
      requested_by: input.requestedBy,
      at,
    });
    logger.info('Application update requested', {
      id,
      from_version: input.fromVersion,
      to_version: input.targetVersion,
      requested_by: input.requestedBy,
    });
    return { id, target_version: input.targetVersion };
  } finally {
    locked.delete(key);
  }
}
