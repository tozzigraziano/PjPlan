import type { UpdateInfo, UpdateStatus } from '../api/types';

/** Perche' il pulsante «Aggiorna» non e' disponibile (null = disponibile). */
export type UpdateBlocker = 'disabled' | 'agent-offline' | 'in-progress' | 'up-to-date' | 'unknown-latest';

export function updateBlocker(info: UpdateInfo): UpdateBlocker | null {
  if (info.updater_mode !== 'agent') return 'disabled';
  if (!info.latest) return 'unknown-latest';
  if (!info.update_available) return 'up-to-date';
  if (info.in_progress) return 'in-progress';
  if (!info.agent?.alive) return 'agent-offline';
  return null;
}

/** Fase di un aggiornamento avviato da questa pagina: waiting = richiesta scritta, non ancora presa in carico. */
export type UpdatePhase = 'waiting' | 'running' | 'ok' | 'failed';

/**
 * Fase dell'aggiornamento `requestId` ricavata dalla risposta di GET /system/update.
 * Senza id (pagina aperta durante un aggiornamento avviato altrove) si segue lo stato corrente dell'agente.
 */
export function updatePhase(info: UpdateInfo, requestId: string | null): UpdatePhase | null {
  const { status } = info;
  if (requestId === null) {
    if (status.state === 'running' && info.in_progress) return 'running';
    return info.pending_request ? 'waiting' : null;
  }
  if (status.id === requestId && (status.state === 'running' || status.state === 'ok' || status.state === 'failed')) {
    return status.state;
  }
  return 'waiting';
}

/** Aggiornamento riuscito e nuova versione gia' attiva: la pagina puo' essere ricaricata. */
export function isUpdateComplete(info: UpdateInfo, requestId: string | null): boolean {
  const { status } = info;
  if (status.state !== 'ok' || (requestId !== null && status.id !== requestId)) return false;
  return status.to_version === null || status.to_version === info.current.version;
}

export const STEP_ORDER = ['backup', 'download', 'pull', 'restart', 'health', 'rollback', 'done'] as const;

export function knownStep(status: Pick<UpdateStatus, 'step'>): (typeof STEP_ORDER)[number] | null {
  return STEP_ORDER.find((step) => step === status.step) ?? null;
}

const DISMISS_PREFIX = 'pjplan.update.dismissed.';

export const dismissStorageKey = (userId: number): string => `${DISMISS_PREFIX}${userId}`;

export function readDismissedVersion(storage: Pick<Storage, 'getItem'>, userId: number): string | null {
  try {
    return storage.getItem(dismissStorageKey(userId));
  } catch {
    return null;
  }
}

export function writeDismissedVersion(storage: Pick<Storage, 'setItem'>, userId: number, version: string): void {
  try {
    storage.setItem(dismissStorageKey(userId), version);
  } catch {
    // archiviazione non disponibile: l'avviso tornera' a ogni caricamento
  }
}

/** Il banner compare per una versione nuova non ancora chiusa dall'utente. */
export function shouldShowBanner(info: Pick<UpdateInfo, 'update_available' | 'latest'> | null, dismissed: string | null): boolean {
  return Boolean(info?.update_available && info.latest && info.latest.version !== dismissed);
}

/** Ultime righe non vuote del log dell'agente. */
export const lastLines = (log: readonly string[], limit = 15): string[] => log.filter((line) => line.trim() !== '').slice(-limit);

/** Versione da mostrare ("1.2.0" -> "v1.2.0"); non-semver (es. "unknown") resta com'e'. */
export const versionLabel = (version: string): string => (/^\d/.test(version) ? `v${version}` : version);
