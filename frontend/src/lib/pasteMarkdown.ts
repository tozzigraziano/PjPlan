// Conversione di ciò che si incolla da applicazioni esterne (email, Excel, pagine web, Word, ...) in Markdown.
// Si usa l'HTML degli appunti quando ha una struttura (titoli, elenchi, tabelle, grassetto, link, ...); i dati
// tabulari in testo semplice (colonne separate da tabulazioni, come da Excel o da un foglio di calcolo) diventano
// una tabella. Se non c'è nulla da convertire si restituisce null e il browser incolla il testo com'è.

export interface ClipboardPayload {
  html: string;
  text: string;
}

const SKIPPED = new Set(['SCRIPT', 'STYLE', 'HEAD', 'META', 'TITLE', 'LINK', 'XML', 'NOSCRIPT', 'TEMPLATE', 'O:P', 'COLGROUP', 'COL']);
// Elementi che indicano una formattazione da conservare: senza, l'HTML è solo "testo" e si incolla il testo semplice
const SEMANTIC = 'a,b,strong,i,em,s,del,strike,code,pre,blockquote,h1,h2,h3,h4,h5,h6,ul,ol,li,table,hr';
const SAFE_HREF = /^(https?:|mailto:|tel:)/i;

interface Options {
  /** Dentro una cella di tabella: niente tabelle annidate né blocchi su più righe. */
  flat: boolean;
}

const isElement = (node: Node): node is Element => node.nodeType === 1;
const isText = (node: Node): node is Text => node.nodeType === 3;

function styleOf(element: Element): { bold: boolean; italic: boolean; strike: boolean } {
  const style = (element.getAttribute('style') ?? '').toLowerCase();
  const weight = /font-weight\s*:\s*([a-z0-9]+)/.exec(style)?.[1];
  return {
    bold: weight !== undefined && (weight === 'bold' || weight === 'bolder' || Number(weight) >= 600),
    italic: /font-style\s*:\s*italic/.test(style),
    strike: /text-decoration[^;]*line-through/.test(style),
  };
}

const escapeText = (text: string): string =>
  text
    .replace(/\\/g, '\\\\')
    .replace(/([`*[\]<>])/g, '\\$1')
    .replace(/(^|\s)_|_(?=\s|$)/g, (match) => match.replace('_', '\\_'));

/** Racchiude il testo con un marcatore tenendo gli spazi iniziali e finali fuori dal marcatore. */
function wrap(text: string, marker: string): string {
  const core = text.trim();
  if (!core) return text;
  const lead = text.slice(0, text.length - text.trimStart().length);
  const trail = text.slice(text.trimEnd().length);
  return `${lead}${marker}${core}${marker}${trail}`;
}

function inline(node: Node): string {
  if (isText(node)) return escapeText((node.nodeValue ?? '').replace(/[\s\u00a0]+/g, ' '));
  if (!isElement(node) || SKIPPED.has(node.tagName.toUpperCase())) return '';
  const tag = node.tagName.toUpperCase();
  if (tag === 'BR') return '\n';
  if (tag === 'IMG') return escapeText(node.getAttribute('alt') ?? '');
  const content = (): string => Array.from(node.childNodes, (child) => inline(child)).join('');
  const style = styleOf(node);
  let result = content();
  if (tag === 'CODE' || tag === 'KBD' || tag === 'SAMP' || tag === 'TT') {
    const raw = (node.textContent ?? '').replace(/\s+/g, ' ').trim();
    return raw ? `\`${raw.replace(/`/g, "'")}\`` : '';
  }
  if (tag === 'A') {
    const href = (node.getAttribute('href') ?? '').trim();
    const label = result.trim();
    if (!SAFE_HREF.test(href) || !label) return result;
    const bare = href.replace(/^mailto:/i, '');
    if ((node.textContent ?? '').trim() === href || (node.textContent ?? '').trim() === bare) return href.startsWith('mailto:') ? bare : href;
    return `[${label}](${href.replace(/[()\s]/g, (char) => encodeURIComponent(char))})`;
  }
  // Google Docs avvolge tutto in <b style="font-weight:normal">: lo stile esplicito vince sul tag
  const explicitWeight = /font-weight/i.test(node.getAttribute('style') ?? '');
  const bold = ((tag === 'B' || tag === 'STRONG') && !(explicitWeight && !style.bold)) || (tag === 'SPAN' && style.bold) || (tag === 'FONT' && style.bold);
  const italic = tag === 'I' || tag === 'EM' || tag === 'CITE' || style.italic;
  const strike = tag === 'S' || tag === 'DEL' || tag === 'STRIKE' || style.strike;
  if (strike) result = wrap(result, '~~');
  if (italic) result = wrap(result, '*');
  if (bold) result = wrap(result, '**');
  return result;
}

const INLINE_TAGS = new Set(['A', 'B', 'STRONG', 'I', 'EM', 'U', 'S', 'DEL', 'STRIKE', 'SPAN', 'FONT', 'CODE', 'KBD', 'SAMP', 'TT', 'SUB', 'SUP', 'SMALL', 'MARK', 'CITE', 'ABBR', 'BR', 'IMG', 'LABEL', 'Q', 'TIME', 'BIG']);

const isBlock = (node: Node): boolean => isElement(node) && !INLINE_TAGS.has(node.tagName.toUpperCase()) && !SKIPPED.has(node.tagName.toUpperCase());

const cleanParagraph = (text: string): string =>
  text
    .split('\n')
    .map((line) => line.trim())
    .join('\n')
    .replace(/\n{2,}/g, '\n')
    // Word esporta gli elenchi come paragrafi che iniziano con un pallino
    .replace(/^[·•▪●◦]\s+/, '- ')
    .trim();

function renderList(list: Element, options: Options): string {
  const ordered = list.tagName.toUpperCase() === 'OL';
  const start = Number(list.getAttribute('start')) || 1;
  const items = Array.from(list.children).filter((child) => child.tagName.toUpperCase() === 'LI');
  return items
    .map((item, index) => {
      const marker = ordered ? `${start + index}. ` : '- ';
      const body = blocks(item.childNodes, options).join('\n');
      const lines = body.split('\n');
      return [`${marker}${lines[0] ?? ''}`, ...lines.slice(1).map((line) => (line ? `${' '.repeat(marker.length)}${line}` : line))].join('\n');
    })
    .join('\n');
}

const cellText = (cell: Element): string =>
  blocks(cell.childNodes, { flat: true })
    .join('\n')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .join('<br>')
    .replace(/\|/g, '\\|');

function tableRows(table: Element): Element[][] {
  return Array.from(table.querySelectorAll('tr'))
    .filter((row) => row.closest('table') === table)
    .map((row) => Array.from(row.children).filter((cell) => /^(TD|TH)$/i.test(cell.tagName)))
    .filter((cells) => cells.length > 0);
}

function renderTable(table: Element, options: Options): string[] {
  const rows = tableRows(table);
  const columns = Math.max(0, ...rows.map((cells) => cells.length));
  // Tabelle di impaginazione (una sola colonna, tipiche delle email): il contenuto resta testo normale
  if (columns <= 1 || options.flat) {
    return rows.flatMap((cells) => (columns <= 1 ? cells.flatMap((cell) => blocks(cell.childNodes, options)) : [cells.map((cell) => cellText(cell)).filter(Boolean).join(' | ')]));
  }
  const lines = rows.map((cells) => `| ${Array.from({ length: columns }, (_, index) => (cells[index] ? cellText(cells[index]) : '')).join(' | ')} |`);
  const header = lines[0];
  return [[header, `| ${Array.from({ length: columns }, () => '---').join(' | ')} |`, ...lines.slice(1)].join('\n')];
}

function blocks(nodes: NodeListOf<ChildNode>, options: Options): string[] {
  const out: string[] = [];
  let run = '';
  const flush = () => {
    const paragraph = cleanParagraph(run);
    if (paragraph) out.push(paragraph);
    run = '';
  };
  for (const node of Array.from(nodes)) {
    if (!isBlock(node)) {
      run += inline(node);
      continue;
    }
    flush();
    const element = node as Element;
    const tag = element.tagName.toUpperCase();
    if (/^H[1-6]$/.test(tag)) {
      const text = cleanParagraph(Array.from(element.childNodes, (child) => inline(child)).join('')).replace(/\n/g, ' ');
      if (text) out.push(options.flat ? text : `${'#'.repeat(Number(tag[1]))} ${text}`);
    } else if (tag === 'UL' || tag === 'OL') {
      const list = renderList(element, options);
      if (list) out.push(list);
    } else if (tag === 'LI') {
      out.push(...blocks(element.childNodes, options));
    } else if (tag === 'PRE') {
      const code = (element.textContent ?? '').replace(/\r\n?/g, '\n').replace(/^\n+|\s+$/g, '');
      if (code) {
        const fence = '`'.repeat(Math.max(3, ...Array.from(code.matchAll(/`+/g), (match) => match[0].length + 1)));
        out.push(`${fence}\n${code}\n${fence}`);
      }
    } else if (tag === 'BLOCKQUOTE') {
      const inner = blocks(element.childNodes, options).join('\n\n');
      if (inner) out.push(inner.split('\n').map((line) => (line ? `> ${line}` : '>')).join('\n'));
    } else if (tag === 'HR') {
      out.push('---');
    } else if (tag === 'TABLE') {
      out.push(...renderTable(element, options));
    } else if (tag === 'P') {
      const text = cleanParagraph(Array.from(element.childNodes, (child) => inline(child)).join(''));
      if (text) out.push(text);
    } else {
      out.push(...blocks(element.childNodes, options));
    }
  }
  flush();
  return out;
}

/** HTML degli appunti → Markdown; null se l'HTML non contiene formattazione da conservare. */
export function htmlToMarkdown(html: string): string | null {
  if (!html.trim() || typeof DOMParser === 'undefined') return null;
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const styled = Array.from(doc.body.querySelectorAll('[style]')).some((element) => Object.values(styleOf(element)).some(Boolean));
  if (!styled && !doc.body.querySelector(SEMANTIC)) return null;
  const markdown = blocks(doc.body.childNodes, { flat: false }).join('\n\n').trim();
  return markdown || null;
}

/** Testo con colonne separate da tabulazioni (Excel, fogli di calcolo) → tabella Markdown; null se non è tabulare. */
export function tsvToMarkdown(text: string): string | null {
  const lines = text.replace(/\r\n?/g, '\n').replace(/\n+$/, '').split('\n');
  if (lines.length < 2) return null;
  const rows = lines.map((line) => line.split('\t'));
  const columns = rows[0].length;
  if (columns < 2 || rows.some((row) => row.length !== columns)) return null;
  const cell = (value: string) => value.trim().replace(/^"(.*)"$/s, '$1').replace(/\|/g, '\\|').replace(/\s*\n\s*/g, '<br>');
  const format = (row: string[]) => `| ${row.map(cell).join(' | ')} |`;
  return [format(rows[0]), `| ${Array.from({ length: columns }, () => '---').join(' | ')} |`, ...rows.slice(1).map(format)].join('\n');
}

/** Markdown da inserire al posto del testo incollato, oppure null per lasciare l'incolla del browser. */
export function clipboardToMarkdown({ html, text }: ClipboardPayload): string | null {
  return htmlToMarkdown(html) ?? tsvToMarkdown(text);
}

/** Testo da inserire in `value` tra start ed end: i blocchi su più righe sono separati da una riga vuota. */
export function pasteInto(value: string, start: number, end: number, markdown: string): { text: string; caret: number } {
  const before = value.slice(0, start);
  const after = value.slice(end);
  const multiline = markdown.includes('\n');
  const prefix = multiline && before && !before.endsWith('\n\n') ? (before.endsWith('\n') ? '\n' : '\n\n') : '';
  const suffix = multiline && after && !after.startsWith('\n\n') ? (after.startsWith('\n') ? '\n' : '\n\n') : '';
  const inserted = `${prefix}${markdown}${suffix}`;
  return { text: `${before}${inserted}${after}`, caret: before.length + inserted.length };
}
