// Screenshot facoltativo delle segnalazioni di bug: riconoscimento del formato dai magic bytes, nomi dei file
// generati dal server e risoluzione sicura dei percorsi. Nessun accesso al DB (vedi services/bugReports.ts).
import { realpath, stat } from 'node:fs/promises';
import path from 'node:path';

/** Sottocartella della cartella dei file allegati che contiene gli screenshot. */
export const BUG_REPORT_DIRNAME = 'bug-reports';

export type ScreenshotMime = 'image/png' | 'image/jpeg' | 'image/webp';

export const SCREENSHOT_EXTENSIONS: Record<ScreenshotMime, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
};

/** Byte iniziali sufficienti a riconoscere i formati ammessi. */
export const SNIFF_BYTES = 12;

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

const startsWith = (buffer: Uint8Array, bytes: number[], offset = 0): boolean =>
  buffer.length >= offset + bytes.length && bytes.every((byte, index) => buffer[offset + index] === byte);

/** Formato reale dell'immagine (solo png, jpeg, webp; mai SVG) ricavato dai primi byte, indipendente dal mime dichiarato. */
export function detectScreenshotMime(head: Uint8Array): ScreenshotMime | null {
  if (startsWith(head, PNG_SIGNATURE)) return 'image/png';
  if (startsWith(head, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  // WebP: "RIFF" <dimensione> "WEBP"
  if (startsWith(head, [0x52, 0x49, 0x46, 0x46]) && startsWith(head, [0x57, 0x45, 0x42, 0x50], 8)) return 'image/webp';
  return null;
}

/** Nome del file conservato: solo UUID + estensione fissa, mai derivato dal nome inviato dal client. */
const STORED_NAME_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|webp)$/;
/** File temporaneo dell'upload, prima della verifica dei magic bytes. */
export const TEMP_SUFFIX = '.upload';

export const isStoredScreenshotName = (name: string): boolean => STORED_NAME_PATTERN.test(name);

/** Percorso reale di uno screenshot conservato leggibile, o null se manca o il nome non è quello generato dal backend. */
export async function resolveScreenshot(storedPath: string): Promise<string | null> {
  if (!isStoredScreenshotName(path.basename(storedPath)) || !path.isAbsolute(storedPath)) return null;
  try {
    const real = await realpath(storedPath);
    if (path.basename(real) !== path.basename(storedPath)) return null;
    return (await stat(real)).isFile() ? real : null;
  } catch {
    return null;
  }
}
