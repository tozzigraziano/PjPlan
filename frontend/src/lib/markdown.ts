import DOMPurify from 'dompurify';
import { marked } from 'marked';

marked.setOptions({ gfm: true, breaks: true });

const SAFE_URL = /^(https?:|mailto:|tel:|#|\/(?!\/))/i;
// Collegamenti interni all'applicazione (ancore nella pagina o percorsi della SPA)
const INTERNAL_URL = /^(#|\/(?!\/))/;

// Impostato solo durante una sanificazione sincrona: vedi sanitizeHtml
let keepInternalLinks = false;

// Ogni link esce in una nuova scheda senza referrer; gli schemi non web (javascript:, data:, ...) vengono rimossi
DOMPurify.addHook('afterSanitizeAttributes', (node) => {
  if (node.tagName !== 'A') return;
  const href = node.getAttribute('href');
  if (href !== null && !SAFE_URL.test(href.trim())) node.removeAttribute('href');
  if (!node.hasAttribute('href')) return;
  if (keepInternalLinks && INTERNAL_URL.test((href ?? '').trim())) return;
  node.setAttribute('target', '_blank');
  node.setAttribute('rel', 'noopener noreferrer');
});

export interface SanitizeOptions {
  /** Lascia ancore (#sezione) e percorsi interni (/pagina) senza target="_blank" (usato dalla guida in-app). */
  internalLinks?: boolean;
}

/** Sanifica l'HTML prodotto da marked (niente script, handler on*, iframe, form; niente immagini remote). */
export function sanitizeHtml(html: string, options: SanitizeOptions = {}): string {
  keepInternalLinks = options.internalLinks === true;
  try {
    return DOMPurify.sanitize(html, {
      USE_PROFILES: { html: true },
      FORBID_TAGS: ['img', 'style', 'form', 'input', 'button', 'iframe'],
      FORBID_ATTR: ['style'],
    });
  } finally {
    keepInternalLinks = false;
  }
}

/**
 * Markdown (GFM) → HTML sicuro: il testo è contenuto utente, quindi l'HTML prodotto da marked passa sempre da
 * DOMPurify (niente script, handler on*, iframe, form; le immagini remote sono escluse per non tracciare chi legge).
 */
export function renderMarkdown(source: string | null | undefined, options: SanitizeOptions = {}): string {
  if (!source || !source.trim()) return '';
  const html = marked.parse(source, { async: false });
  return sanitizeHtml(html, options);
}
