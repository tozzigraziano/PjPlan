import { api } from './http';

export interface DownloadedFile {
  blob: Blob;
  fileName: string;
}

/** Nome file dall'header Content-Disposition (preferisce `filename*` UTF-8, poi filename="..."), altrimenti il valore di riserva. */
export function fileNameFromDisposition(header: unknown, fallback: string): string {
  if (typeof header !== 'string') return fallback;
  const match = /filename\*\s*=\s*UTF-8''([^;]+)/i.exec(header) ?? /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(header);
  if (!match) return fallback;
  try {
    return decodeURIComponent(match[1]).trim() || fallback;
  } catch {
    return match[1].trim() || fallback;
  }
}

/** Scarica un file con la richiesta autenticata (bearer + refresh) del client API. */
export async function fetchFile(url: string, params: Record<string, unknown>, fallbackName: string): Promise<DownloadedFile> {
  const response = await api.http.get<Blob>(url, { params, responseType: 'blob' });
  return { blob: response.data, fileName: fileNameFromDisposition(response.headers['content-disposition'], fallbackName) };
}

/** Avvia il salvataggio nel browser di un Blob (link temporaneo). */
export function saveBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export const saveFile = (file: DownloadedFile): void => saveBlob(file.blob, file.fileName);
