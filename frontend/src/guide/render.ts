import { Marked } from 'marked';
import { sanitizeHtml } from '../lib/markdown';
import { HEADING_ID_SUFFIX, anchorId, type ParsedSection } from './parse';

/**
 * Markdown di una sezione → HTML sicuro (stessa pipeline marked + DOMPurify del resto dell'applicazione).
 * Le intestazioni ricevono l'id stabile (`sezione` per il titolo, `sezione-id` per le altre) e perdono il suffisso `{#id}`;
 * ancore e percorsi interni restano nella stessa scheda.
 */
export function renderGuideSection(section: Pick<ParsedSection, 'id' | 'source'>): string {
  const marked = new Marked({ gfm: true, breaks: false });
  marked.use({
    renderer: {
      heading(token) {
        const inline = this.parser.parseInline(token.tokens);
        const idMatch = HEADING_ID_SUFFIX.exec(inline);
        const localId = idMatch ? idMatch[1] : null;
        const anchor = token.depth === 1 ? section.id : localId ? anchorId(section.id, localId) : null;
        const content = inline.replace(HEADING_ID_SUFFIX, '');
        // La pagina ha già un <h1>: i titoli della guida scendono di un livello (sezione = h2, sotto-sezione = h3)
        const tag = `h${Math.min(6, token.depth + 1)}`;
        return `<${tag}${anchor ? ` id="${anchor}"` : ''}>${content}</${tag}>\n`;
      },
    },
  });
  return sanitizeHtml(marked.parse(section.source, { async: false }), { internalLinks: true });
}
