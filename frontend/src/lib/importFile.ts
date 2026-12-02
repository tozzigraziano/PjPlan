export const EXPORT_FORMAT = 'pjplan-export';
export const EXPORT_VERSION = 1;

export type ImportFileError = 'invalid_json' | 'not_object' | 'bad_format' | 'bad_version';

export type ParsedImport =
  | { ok: true; dump: Record<string, unknown>; version: number; entities: Record<string, number> }
  | { ok: false; error: ImportFileError };

/**
 * Legge il file JSON scelto per l'import (dump di GET /export). Tollera anche l'envelope { data, error } della
 * risposta grezza dell'API. Controlla solo formato e versione: la validazione completa spetta al backend.
 */
export function parseImportFile(text: string): ParsedImport {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return { ok: false, error: 'invalid_json' };
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return { ok: false, error: 'not_object' };
  let dump = value as Record<string, unknown>;
  if ('error' in dump && typeof dump.data === 'object' && dump.data !== null && !Array.isArray(dump.data)) {
    dump = dump.data as Record<string, unknown>;
  }
  if (dump.format !== EXPORT_FORMAT) return { ok: false, error: 'bad_format' };
  if (dump.version !== EXPORT_VERSION) return { ok: false, error: 'bad_version' };
  const entities = Object.fromEntries(
    Object.entries(dump)
      .filter(([, item]) => Array.isArray(item))
      .map(([key, item]) => [key, (item as unknown[]).length]),
  );
  return { ok: true, dump, version: dump.version as number, entities };
}
