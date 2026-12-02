// Struttura dei file Markdown della guida: logica pura, usata sia dall'app sia dallo script `guide:build`
// (quindi senza dipendenze e con importazioni relative esplicite).

/** Suffisso con l'id stabile di un'intestazione: `## Titolo {#id}` (lo stesso in IT ed EN). */
export const HEADING_ID_SUFFIX = /\s*\{#([a-z0-9][a-z0-9-]*)\}\s*$/;

export interface GuideHeading {
  level: number;
  /** Testo senza il suffisso `{#id}` né formattazione inline. */
  text: string;
  /** Id scritto nel file (assente per il titolo `#` della sezione e per le intestazioni senza id). */
  localId: string | null;
  /** Id completo usato come ancora nel DOM: `sezione` per il titolo, `sezione-id` per le altre. */
  anchor: string | null;
}

export interface ParsedSection {
  /** Id della sezione, dal nome del file (`09-slot-planning.md` → `slot-planning`). */
  id: string;
  order: number;
  title: string;
  headings: GuideHeading[];
  source: string;
  /** Testo semplice (senza sintassi Markdown) usato dalla ricerca. */
  text: string;
}

const FILE_NAME = /(?:^|[\\/])(\d+)-([a-z0-9-]+)\.md$/;

export function parseFileName(path: string): { order: number; id: string } | null {
  const match = FILE_NAME.exec(path);
  return match ? { order: Number(match[1]), id: match[2] } : null;
}

export function anchorId(sectionId: string, localId?: string | null): string {
  return localId ? `${sectionId}-${localId}` : sectionId;
}

/** Toglie la formattazione inline più comune (codice, enfasi, link, tag HTML) lasciando il testo leggibile. */
export function stripInline(text: string): string {
  return text
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/<\/?(?:kbd|a|b|i|em|strong|br|span|mark|sub|sup)\b[^>]*>/gi, '')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/(\*\*|__)(.*?)\1/g, '$2')
    .replace(/(\*|_)(.*?)\1/g, '$2')
    .replace(/\s+/g, ' ')
    .trim();
}

const FENCE = /^\s*(```|~~~)/;
const ATX = /^(#{1,6})\s+(.*?)\s*#*\s*$/;

export interface RawHeading {
  line: number;
  level: number;
  raw: string;
}

/** Intestazioni ATX (`#`...) fuori dai blocchi di codice, in ordine. */
export function scanHeadings(source: string): RawHeading[] {
  const headings: RawHeading[] = [];
  let fence: string | null = null;
  source.split(/\r?\n/).forEach((line, index) => {
    const fenceMatch = FENCE.exec(line);
    if (fenceMatch) {
      fence = fence === null ? fenceMatch[1] : fence === fenceMatch[1] ? null : fence;
      return;
    }
    if (fence !== null) return;
    const match = ATX.exec(line);
    if (match) headings.push({ line: index, level: match[1].length, raw: match[2] });
  });
  return headings;
}

/** Testo semplice del documento, per la ricerca: via tabelle, link e simboli di formattazione (il codice resta). */
export function plainText(source: string): string {
  const lines: string[] = [];
  let fence: string | null = null;
  for (const line of source.split(/\r?\n/)) {
    const fenceMatch = FENCE.exec(line);
    if (fenceMatch) {
      fence = fence === null ? fenceMatch[1] : fence === fenceMatch[1] ? null : fence;
      continue;
    }
    if (/^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(line)) continue;
    const cleaned = line
      .replace(HEADING_ID_SUFFIX, '')
      .replace(/^\s*(#{1,6}|>|[-*+]|\d+\.)\s+/, '')
      .replace(/\|/g, ' ');
    lines.push(stripInline(cleaned));
  }
  return lines.filter(Boolean).join('\n');
}

export function parseSection(fileName: string, source: string): ParsedSection {
  const file = parseFileName(fileName);
  if (!file) throw new Error(`Invalid guide file name: ${fileName} (expected NN-section-id.md)`);
  const headings = scanHeadings(source).map((heading): GuideHeading => {
    const idMatch = HEADING_ID_SUFFIX.exec(heading.raw);
    const localId = idMatch ? idMatch[1] : null;
    const text = stripInline(heading.raw.replace(HEADING_ID_SUFFIX, ''));
    return {
      level: heading.level,
      text,
      localId,
      anchor: heading.level === 1 ? file.id : localId ? anchorId(file.id, localId) : null,
    };
  });
  const title = headings.find((heading) => heading.level === 1)?.text ?? file.id;
  return { id: file.id, order: file.order, title, headings, source, text: plainText(source) };
}

/** Sezioni ordinate dal prefisso numerico del nome del file. */
export function parseSections(files: Record<string, string>): ParsedSection[] {
  return Object.entries(files)
    .map(([name, source]) => parseSection(name, source))
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
}
