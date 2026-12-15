import type { AttachmentsConfig } from '../api/types';

export const isWebUrl = (value: string): boolean => /^https?:\/\//i.test(value.trim());

/** Cosa farà il server del documento che si sta salvando (mostrato nel dialog dell'allegato). */
export type AttachmentOutcome =
  | { kind: 'none' }
  /** File scelto con il selettore: caricato e conservato nella cartella dedicata */
  | { kind: 'upload' }
  /** URL http(s): è sempre e solo un collegamento */
  | { kind: 'web' }
  /** Percorso locale con modalità "copy" e cartelle sorgente consentite: copiato se rientra in una di esse */
  | { kind: 'copy' }
  /** Percorso locale in modalità "link": registrato soltanto il riferimento */
  | { kind: 'link' }
  /** Modalità "copy" ma nessuna cartella sorgente consentita: nulla viene copiato */
  | { kind: 'link-no-roots' };

export function attachmentOutcome(input: { hasFile: boolean; fileUrl: string; config: AttachmentsConfig | null }): AttachmentOutcome {
  const { hasFile, config } = input;
  const fileUrl = input.fileUrl.trim();
  if (hasFile) return { kind: 'upload' };
  if (fileUrl === '') return { kind: 'none' };
  if (isWebUrl(fileUrl)) return { kind: 'web' };
  if (config?.mode === 'copy') return { kind: config.copy_enabled ? 'copy' : 'link-no-roots' };
  return { kind: 'link' };
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB'];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toLocaleString('en', { maximumFractionDigits: 1 })} ${units[unit]}`;
}

export const exceedsLimit = (file: Pick<File, 'size'>, maxMb: number): boolean => file.size > maxMb * 1024 * 1024;

export interface AttachmentFormFields {
  title: string;
  fileName: string;
  notes: string;
  taskId: number | null;
  offerId?: number | null;
}

/**
 * Corpo multipart per caricare un file: i campi vuoti non marcati come tali restano omessi (il nome file diventa
 * quello del file scelto), `task_id`/`offer_id` vuoti = allegato del progetto.
 */
export function attachmentFormData(fields: AttachmentFormFields, file: File): FormData {
  const form = new FormData();
  form.append('title', fields.title.trim());
  if (fields.fileName.trim()) form.append('file_name', fields.fileName.trim());
  form.append('notes', fields.notes);
  form.append('task_id', fields.taskId === null ? '' : String(fields.taskId));
  if (fields.offerId !== undefined) form.append('offer_id', fields.offerId === null ? '' : String(fields.offerId));
  form.append('file', file);
  return form;
}
