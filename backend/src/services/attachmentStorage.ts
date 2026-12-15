// Impostazioni e operazioni sui file degli allegati (cartella dedicata, modalità link/copia, radici sorgente consentite).
import type { Attachment, PrismaClient } from '@prisma/client';
import path from 'node:path';
import { rm } from 'node:fs/promises';
import type { Env } from '../config/env';
import {
  DEFAULT_ATTACHMENTS_DIR,
  checkCopySource,
  copyToStorage,
  ensureWritableDir,
  localPathFrom,
  sanitizeFileName,
} from '../lib/attachmentFiles';
import { unprocessable } from '../lib/errors';
import { logger } from '../lib/logger';
import type { Db } from './calendar';

export const ATTACHMENTS_MODE_SETTING = 'attachments_mode';
export const ATTACHMENTS_DIR_SETTING = 'attachments_storage_dir';
export const ATTACHMENTS_ROOTS_SETTING = 'attachments_source_roots';

export type AttachmentsMode = 'link' | 'copy';

export interface AttachmentSettings {
  mode: AttachmentsMode;
  /** Cartella effettiva dei file conservati (setting, altrimenti ATTACHMENTS_DIR, altrimenti il default del backend) */
  storageDir: string;
  /** true se la cartella arriva dal setting (non dal default) */
  storageDirCustom: boolean;
  sourceRoots: string[];
}

const stringValue = (value: unknown): string | null => (typeof value === 'string' && value.trim() !== '' ? value.trim() : null);

export const defaultStorageDir = (env: Pick<Env, 'ATTACHMENTS_DIR'>): string =>
  env.ATTACHMENTS_DIR ? path.resolve(env.ATTACHMENTS_DIR) : DEFAULT_ATTACHMENTS_DIR;

export async function getAttachmentSettings(db: Db, env: Pick<Env, 'ATTACHMENTS_DIR'>): Promise<AttachmentSettings> {
  const rows = await db.setting.findMany({
    where: { key: { in: [ATTACHMENTS_MODE_SETTING, ATTACHMENTS_DIR_SETTING, ATTACHMENTS_ROOTS_SETTING] } },
  });
  const value = (key: string) => rows.find((row) => row.key === key)?.value;
  const configuredDir = stringValue(value(ATTACHMENTS_DIR_SETTING));
  const roots = value(ATTACHMENTS_ROOTS_SETTING);
  return {
    mode: value(ATTACHMENTS_MODE_SETTING) === 'copy' ? 'copy' : 'link',
    storageDir: configuredDir && path.isAbsolute(configuredDir) ? path.resolve(configuredDir) : defaultStorageDir(env),
    storageDirCustom: configuredDir !== null && path.isAbsolute(configuredDir),
    sourceRoots: Array.isArray(roots) ? roots.filter((entry): entry is string => typeof entry === 'string' && path.isAbsolute(entry)) : [],
  };
}

/** Un file conservato in questo momento: percorso assoluto e dimensione. */
export interface StoredFile {
  path: string;
  size: number;
}

/**
 * Modalità "copy": un percorso locale digitato viene copiato nella cartella dedicata solo se sta dentro una delle
 * cartelle sorgente consentite. Restituisce null se il valore resta un semplice collegamento (modalità link, URL
 * http(s), percorso relativo o fuori dalle radici); 422 se è nelle radici ma il file non è utilizzabile.
 */
export async function copyTypedPathIfAllowed(
  settings: AttachmentSettings,
  fileUrl: string,
  maxBytes: number,
): Promise<StoredFile | null> {
  if (settings.mode !== 'copy' || settings.sourceRoots.length === 0) return null;
  const local = localPathFrom(fileUrl);
  if (local === null) return null;
  const check = await checkCopySource(local, settings.sourceRoots, settings.storageDir);
  if (check.kind === 'outside') return null;
  if (check.kind === 'unavailable') {
    throw unprocessable('The file does not exist, is not a regular file or is not inside an allowed source folder', 'ATTACHMENT_SOURCE_UNAVAILABLE');
  }
  if (check.size > maxBytes) {
    throw unprocessable(`The file is larger than the ${Math.round(maxBytes / 1024 / 1024)} MB limit`, 'ATTACHMENT_TOO_LARGE');
  }
  try {
    const target = await copyToStorage(check.realPath, settings.storageDir, sanitizeFileName(path.basename(check.realPath)));
    return { path: target, size: check.size };
  } catch (error) {
    logger.warn('Could not copy the file into the attachment storage folder', { error });
    throw unprocessable('The file could not be copied into the storage folder', 'STORAGE_COPY_FAILED');
  }
}

/** Rimozione best effort dei file conservati (errori solo registrati nel log). */
export async function removeStoredFiles(paths: (string | null | undefined)[]): Promise<void> {
  for (const stored of new Set(paths.filter((entry): entry is string => !!entry))) {
    try {
      await rm(stored, { force: true });
    } catch (error) {
      logger.warn('Could not delete stored attachment file', { path: stored, error });
    }
  }
}

/** Percorsi dei file conservati degli allegati selezionati (da leggere PRIMA di una cancellazione a cascata). */
export async function storedPathsOf(
  db: Db | PrismaClient,
  where: { projectId?: number; taskId?: number; offerId?: number },
): Promise<string[]> {
  const rows = await db.attachment.findMany({ where: { ...where, storedPath: { not: null } }, select: { storedPath: true } });
  return rows.flatMap((row) => (row.storedPath ? [row.storedPath] : []));
}

export const hasStoredFile = (attachment: Pick<Attachment, 'storedPath'>): boolean => attachment.storedPath !== null;

export async function assertStorageDirUsable(dir: string): Promise<void> {
  try {
    await ensureWritableDir(dir);
  } catch (error) {
    logger.warn('Attachment storage directory is not writable', { dir, error });
    throw unprocessable('The storage folder cannot be created or is not writable', 'STORAGE_DIR_NOT_WRITABLE');
  }
}
