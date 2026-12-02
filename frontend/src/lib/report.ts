import type { EmailPayload } from '../api/types';
import type { ReportKind, ReportParams } from '../api/endpoints';

// Contenuti selezionabili dei report: gli stessi `sections` accettati dal backend (services/reports.ts).
export const REPORT_SECTIONS = {
  projects: ['hours', 'tasks', 'assignments', 'comments', 'attachments'],
  tasks: ['hours', 'assignments', 'comments', 'attachments'],
  resources: ['hours', 'assignments', 'absences', 'travel_blocks'],
} as const satisfies Record<ReportKind, readonly string[]>;

export type ReportLang = 'it' | 'en';

export interface ReportSelection {
  sections: readonly string[];
  lang: ReportLang;
  from?: string;
  to?: string;
}

/**
 * Parametri di query dei report: `sections` in ordine canonico (solo valori ammessi per il tipo), separati da
 * virgola. Restituisce null se non è selezionato alcun contenuto (il backend richiede almeno una sezione).
 */
export function reportParams(kind: ReportKind, selection: ReportSelection): ReportParams | null {
  const allowed: readonly string[] = REPORT_SECTIONS[kind];
  const sections = allowed.filter((section) => selection.sections.includes(section));
  if (sections.length === 0) return null;
  const params: ReportParams = { sections: sections.join(','), lang: selection.lang };
  if (kind === 'resources') {
    if (selection.from) params.from = selection.from;
    if (selection.to) params.to = selection.to;
  }
  return params;
}

/** `mailto:` con destinatari e oggetto: il corpo HTML non può essere trasportato da mailto (va incollato). */
export function buildMailto(recipients: readonly string[], subject: string): string {
  const to = recipients.map((address) => encodeURIComponent(address).replace(/%40/g, '@')).join(',');
  return `mailto:${to}?subject=${encodeURIComponent(subject)}`;
}

/** Versione testuale (text/plain) dell'HTML del report, per i client di posta che non accettano text/html. */
export function htmlToPlainText(html: string): string {
  const withBreaks = html
    .replace(/<\/(tr|p|h[1-6]|li|div|table)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/t[dh]>/gi, '\t');
  const text = new DOMParser().parseFromString(withBreaks, 'text/html').body.textContent ?? '';
  return text
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export interface ClipboardLike {
  write?: (items: ClipboardItem[]) => Promise<void>;
  writeText?: (text: string) => Promise<void>;
}

/**
 * Copia l'HTML negli appunti come text/html (+ text/plain di riserva). Se il browser non supporta
 * ClipboardItem o nega il permesso, prova il solo testo; restituisce false se nulla è stato copiato.
 */
export async function copyHtmlToClipboard(html: string, clipboard: ClipboardLike | undefined = navigator.clipboard): Promise<boolean> {
  const plain = htmlToPlainText(html);
  if (!clipboard) return false;
  if (clipboard.write && typeof ClipboardItem !== 'undefined') {
    try {
      await clipboard.write([
        new ClipboardItem({
          'text/html': new Blob([html], { type: 'text/html' }),
          'text/plain': new Blob([plain], { type: 'text/plain' }),
        }),
      ]);
      return true;
    } catch {
      // permesso negato o formato non supportato: ripiega sul solo testo
    }
  }
  if (clipboard.writeText) {
    try {
      await clipboard.writeText(plain);
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

export interface PreparedEmail {
  /** true se l'HTML è stato copiato negli appunti (altrimenti l'utente deve copiarlo a mano). */
  copied: boolean;
  mailto: string;
  recipients: number;
}

/** Copia l'HTML del report e apre la composizione email con destinatari e oggetto già compilati. */
export async function prepareEmail(
  payload: EmailPayload,
  deps: { clipboard?: ClipboardLike; open?: (url: string) => void } = {},
): Promise<PreparedEmail> {
  const copied = await copyHtmlToClipboard(payload.html, 'clipboard' in deps ? deps.clipboard : navigator.clipboard);
  const mailto = buildMailto(payload.recipients, payload.subject);
  (deps.open ?? ((url: string) => void window.open(url, '_self')))(mailto);
  return { copied, mailto, recipients: payload.recipients.length };
}
