import type { ParsedSection } from './parse';

/** Minuscolo e senza accenti: la ricerca ignora maiuscole e diacritici ("Pianificazione" = "pianificazióne"). */
export function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase();
}

export function searchTerms(query: string): string[] {
  return normalize(query)
    .split(/\s+/)
    .filter((term) => term.length > 0);
}

export interface SearchResult {
  id: string;
  title: string;
  /** Titoli delle sotto-sezioni che contengono tutti i termini (al massimo 3). */
  headings: { anchor: string; text: string }[];
  snippet: string;
}

const SNIPPET_RADIUS = 70;

function snippetFor(text: string, terms: string[]): string {
  const flat = text.replace(/\s+/g, ' ');
  const normal = normalize(flat);
  // normalize() può cambiare la lunghezza solo con caratteri speciali: in tal caso si ripiega sull'inizio del testo
  if (normal.length !== flat.length) return flat.slice(0, SNIPPET_RADIUS * 2);
  const first = Math.min(...terms.map((term) => normal.indexOf(term)).filter((index) => index >= 0));
  if (!Number.isFinite(first)) return flat.slice(0, SNIPPET_RADIUS * 2);
  const start = Math.max(0, first - SNIPPET_RADIUS);
  const end = Math.min(flat.length, first + SNIPPET_RADIUS);
  return `${start > 0 ? '…' : ''}${flat.slice(start, end).trim()}${end < flat.length ? '…' : ''}`;
}

/** Sezioni che contengono TUTTI i termini (titolo, intestazioni o testo); quelle con il titolo corrispondente vengono prima. */
export function searchGuide(sections: readonly ParsedSection[], query: string): SearchResult[] {
  const terms = searchTerms(query);
  if (terms.length === 0) return [];
  return sections
    .map((section) => {
      const haystack = normalize(`${section.title}\n${section.text}`);
      if (!terms.every((term) => haystack.includes(term))) return null;
      const titleHit = terms.every((term) => normalize(section.title).includes(term));
      const headings = section.headings
        .filter((heading) => heading.level > 1 && heading.anchor && terms.every((term) => normalize(heading.text).includes(term)))
        .slice(0, 3)
        .map((heading) => ({ anchor: heading.anchor as string, text: heading.text }));
      const result: SearchResult = { id: section.id, title: section.title, headings, snippet: snippetFor(section.text, terms) };
      return { result, rank: titleHit ? 0 : headings.length > 0 ? 1 : 2, order: section.order };
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null)
    .sort((a, b) => a.rank - b.rank || a.order - b.order)
    .map((entry) => entry.result);
}

interface Range {
  start: number;
  end: number;
}

/** Intervalli (sull'originale) che corrispondono ai termini, ignorando maiuscole e accenti. */
export function findRanges(text: string, terms: readonly string[]): Range[] {
  let normal = '';
  const origin: number[] = [];
  let index = 0;
  for (const char of text) {
    const folded = normalize(char);
    for (let i = 0; i < folded.length; i++) origin.push(index);
    normal += folded;
    index += char.length;
  }
  const ranges: Range[] = [];
  for (const term of terms) {
    let from = 0;
    for (let at = normal.indexOf(term, from); at >= 0; at = normal.indexOf(term, from)) {
      const last = at + term.length - 1;
      const lastChar = text.codePointAt(origin[last]) ?? 0;
      const end = origin[last] + (lastChar > 0xffff ? 2 : 1);
      ranges.push({ start: origin[at], end });
      from = at + term.length;
    }
  }
  ranges.sort((a, b) => a.start - b.start || b.end - a.end);
  const merged: Range[] = [];
  for (const range of ranges) {
    const previous = merged[merged.length - 1];
    if (previous && range.start <= previous.end) previous.end = Math.max(previous.end, range.end);
    else merged.push({ ...range });
  }
  return merged;
}

/** Evidenzia i termini con `<mark>` nei soli nodi di testo di un HTML già sanificato. */
export function highlightHtml(html: string, terms: readonly string[]): string {
  if (terms.length === 0) return html;
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!(node.parentElement?.closest('mark, pre, script, style'))) nodes.push(node as Text);
  }
  for (const node of nodes) {
    const text = node.data;
    const ranges = findRanges(text, terms);
    if (ranges.length === 0) continue;
    const fragment = doc.createDocumentFragment();
    let cursor = 0;
    for (const range of ranges) {
      if (range.start > cursor) fragment.append(text.slice(cursor, range.start));
      const mark = doc.createElement('mark');
      mark.textContent = text.slice(range.start, range.end);
      fragment.append(mark);
      cursor = range.end;
    }
    if (cursor < text.length) fragment.append(text.slice(cursor));
    node.replaceWith(fragment);
  }
  return doc.body.innerHTML;
}
