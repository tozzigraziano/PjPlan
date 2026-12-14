// Gestione dei file degli allegati sul filesystem del server: nomi sicuri, contenimento dei percorsi, copia e
// rimozione. Nessun accesso al DB (vedi services/attachmentStorage.ts).
import { randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { copyFile, mkdir, realpath, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Cartella di default dei file conservati, relativa alla cartella del backend (src/lib o dist/lib → backend/). */
export const DEFAULT_ATTACHMENTS_DIR = path.resolve(__dirname, '..', '..', 'storage', 'attachments');

const RESERVED_WINDOWS_NAMES = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])(\..*)?$/i;
const MAX_STORED_NAME = 120;
/** Formato dei nomi dei file conservati: UUID + "-" + nome ripulito (nessun separatore di percorso possibile). */
const STORED_NAME_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}-[^\\/:*?"<>|\u0000-\u001f]+$/i;

/** Nome file ripulito: niente cartelle, caratteri di controllo/speciali, nomi riservati di Windows o file nascosti. */
export function sanitizeFileName(original: string): string {
  const base = original.normalize('NFC').split(/[\\/]/).pop() ?? '';
  let name = base
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/[^\p{L}\p{N}._ -]+/gu, '_')
    .replace(/\s+/g, ' ')
    .replace(/^[.\s]+/, '')
    .replace(/[.\s]+$/, '');
  if (name.length > MAX_STORED_NAME) {
    const ext = path.extname(name).slice(0, 20);
    name = `${name.slice(0, MAX_STORED_NAME - ext.length)}${ext}`;
  }
  if (name === '') name = 'file';
  if (RESERVED_WINDOWS_NAMES.test(name)) name = `_${name}`;
  return name;
}

/** Nome univoco del file conservato: identificativo casuale + nome originale ripulito. */
export const storedFileName = (original: string): string => `${randomUUID()}-${sanitizeFileName(original)}`;

/** Nome originale (ripulito) ricavato dal nome del file conservato, per il download. */
export function originalNameOf(storedPath: string): string {
  const base = path.basename(storedPath);
  return STORED_NAME_PATTERN.test(base) ? base.slice(37) : base;
}

/** true se `target` coincide con `root` o sta al suo interno (confronto lessicale, case-insensitive su Windows). */
export function isInside(root: string, target: string): boolean {
  const relative = path.relative(root, target);
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
}

/** Percorso locale da un valore digitato: percorso assoluto o URL file:; null per http(s), percorsi relativi e altro. */
export function localPathFrom(value: string): string | null {
  const trimmed = value.trim();
  if (/^file:/i.test(trimmed)) {
    try {
      return fileURLToPath(trimmed);
    } catch {
      return null;
    }
  }
  if (/^[a-z][a-z0-9+.-]+:\/\//i.test(trimmed) || trimmed === '') return null;
  return path.isAbsolute(trimmed) ? path.normalize(trimmed) : null;
}

export function isFilesystemRoot(dir: string): boolean {
  const resolved = path.resolve(dir);
  return path.parse(resolved).root === resolved;
}

/** Crea la cartella se manca e verifica che vi si possa scrivere (file di prova rimosso subito). */
export async function ensureWritableDir(dir: string): Promise<void> {
  await mkdir(dir, { recursive: true });
  const probe = path.join(dir, `.write-test-${randomUUID()}`);
  await writeFile(probe, '');
  await rm(probe, { force: true });
}

export type SourceCheck =
  | { kind: 'outside' }
  | { kind: 'unavailable' }
  | { kind: 'ok'; realPath: string; size: number };

/**
 * Verifica che un percorso locale digitato si possa copiare: deve stare (dopo la risoluzione dei collegamenti simbolici)
 * dentro una delle cartelle sorgente consentite, fuori dalla cartella di destinazione e puntare a un file regolare.
 *  - outside: fuori dalle radici consentite (o dentro la cartella di destinazione): resta un semplice collegamento
 *  - unavailable: nelle radici consentite ma mancante, non regolare o con un collegamento che esce dalla radice
 */
export async function checkCopySource(localPath: string, roots: string[], storageDir: string): Promise<SourceCheck> {
  const lexicalRoots = roots.filter((root) => isInside(root, path.resolve(localPath)));
  if (lexicalRoots.length === 0) return { kind: 'outside' };
  let real: string;
  try {
    real = await realpath(localPath);
  } catch {
    return { kind: 'unavailable' };
  }
  const realStorage = await realpath(storageDir).catch(() => path.resolve(storageDir));
  if (isInside(realStorage, real) || isInside(path.resolve(storageDir), real)) return { kind: 'outside' };
  let insideRoot = false;
  for (const root of roots) {
    const realRoot = await realpath(root).catch(() => null);
    if (realRoot !== null && isInside(realRoot, real)) insideRoot = true;
  }
  if (!insideRoot) return { kind: 'unavailable' };
  const info = await stat(real).catch(() => null);
  if (info === null || !info.isFile()) return { kind: 'unavailable' };
  return { kind: 'ok', realPath: real, size: info.size };
}

/** Copia `source` nella cartella allegati con un nome univoco (mai sovrascrive); restituisce il percorso assoluto. */
export async function copyToStorage(source: string, storageDir: string, originalName: string): Promise<string> {
  await mkdir(storageDir, { recursive: true });
  const target = path.join(storageDir, storedFileName(originalName));
  await copyFile(source, target, constants.COPYFILE_EXCL);
  return target;
}

/**
 * Percorso reale di un file conservato leggibile, o null se manca. Il nome deve avere il formato generato dal
 * backend: un valore diverso (dato alterato direttamente nel DB) non viene mai servito.
 */
export async function resolveStoredFile(storedPath: string): Promise<string | null> {
  if (!STORED_NAME_PATTERN.test(path.basename(storedPath)) || !path.isAbsolute(storedPath)) return null;
  try {
    const real = await realpath(storedPath);
    if (path.basename(real) !== path.basename(storedPath)) return null;
    return (await stat(real)).isFile() ? real : null;
  } catch {
    return null;
  }
}
