// Renderer PDF dei report (progetto, task, risorsa). Il layout è calcolato qui, senza usare il flusso di testo
// automatico di pdfkit: ogni riga è misurata e posizionata esplicitamente, così le altezze usate per i salti pagina
// coincidono con quelle disegnate e il testo non si sovrappone mai.
import PDFDocument from 'pdfkit';
import type { Report, ReportBlock, ReportLang } from './report';

type Doc = InstanceType<typeof PDFDocument>;

const MARGIN = 40;
const FOOTER_HEIGHT = 24;
const REGULAR = 'Helvetica';
const BOLD = 'Helvetica-Bold';
const MAX_CELL_CHARS = 3000;
const MAX_IDEAL_COLUMN = 260;
const MAX_WORD_WIDTH = 100;
const MAX_HEADER_WORD_WIDTH = 90;
const CELL_PAD_X = 3;
const CELL_PAD_Y = 3;
// Spazio minimo sotto un titolo di sezione quando il blocco successivo è un altro titolo
const HEADING_KEEP_WITH_NEXT = 44;

const PAGE_LABEL: Record<ReportLang, string> = { it: 'Pagina', en: 'Page' };

/** Helvetica incorporato usa WinAnsi (cp1252): gli altri caratteri sono sostituiti con "?" prima di misurare e scrivere. */
const WIN_ANSI_EXTRA = '€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ';
export function pdfSafeText(value: string): string {
  let out = '';
  for (const char of value.replace(/\r\n?/g, '\n').replace(/\t/g, '    ')) {
    const code = char.codePointAt(0)!;
    if (code === 0xad || code === 0x200b) continue;
    if (char === '\n' || (code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff) || WIN_ANSI_EXTRA.includes(char)) {
      out += char;
    } else if (code < 0x20 || (code >= 0x7f && code < 0xa0)) {
      out += ' ';
    } else {
      out += '?';
    }
  }
  return out;
}

/** Spezza il testo in righe che stanno in `width`: va a capo sugli spazi e spezza le parole più larghe della colonna. */
export function wrapText(doc: Doc, text: string, width: number): string[] {
  const lines: string[] = [];
  const fitCount = (word: string): number => {
    let low = 1;
    let high = word.length;
    while (low < high) {
      const mid = Math.ceil((low + high) / 2);
      if (doc.widthOfString(word.slice(0, mid)) <= width) low = mid;
      else high = mid - 1;
    }
    return low;
  };
  for (const paragraph of pdfSafeText(text).trimEnd().split('\n')) {
    let current = '';
    for (const word of paragraph.split(/ +/)) {
      if (word === '') continue;
      const candidate = current === '' ? word : `${current} ${word}`;
      if (doc.widthOfString(candidate) <= width) {
        current = candidate;
        continue;
      }
      if (current !== '') lines.push(current);
      let rest = word;
      while (doc.widthOfString(rest) > width && rest.length > 1) {
        const count = fitCount(rest);
        lines.push(rest.slice(0, count));
        rest = rest.slice(count);
      }
      current = rest;
    }
    lines.push(current);
  }
  return lines;
}

/** Larghezze delle colonne: ogni colonna ha almeno lo spazio della parola più lunga (limitata), il resto va a chi ha testo lungo. */
export function columnWidths(doc: Doc, columns: string[], rows: string[][], total: number): number[] {
  const pad = 2 * CELL_PAD_X;
  const measure = (font: string, value: string, wordCap: number) => {
    doc.font(font).fontSize(8);
    const text = pdfSafeText(value);
    const longestWord = Math.max(0, ...text.split(/\s+/).map((word) => doc.widthOfString(word)));
    return { ideal: Math.min(doc.widthOfString(text.replace(/\s*\n\s*/g, ' ')), MAX_IDEAL_COLUMN), min: Math.min(longestWord, wordCap) };
  };
  const ideal: number[] = [];
  const min: number[] = [];
  columns.forEach((column, i) => {
    const cells = [measure(BOLD, column, MAX_HEADER_WORD_WIDTH), ...rows.map((row) => measure(REGULAR, (row[i] ?? '').slice(0, MAX_CELL_CHARS), MAX_WORD_WIDTH))];
    ideal.push(Math.max(...cells.map((c) => c.ideal)) + pad);
    min.push(Math.max(...cells.map((c) => c.min)) + pad);
  });
  const sumMin = min.reduce((sum, w) => sum + w, 0);
  if (sumMin >= total) return min.map((w) => (w * total) / sumMin);
  const demand = ideal.map((w, i) => Math.max(0, w - min[i]));
  const sumDemand = demand.reduce((sum, w) => sum + w, 0);
  const spare = total - sumMin;
  if (sumDemand >= spare) return min.map((w, i) => w + (demand[i] * spare) / sumDemand);
  // Tutti i contenuti stanno in una riga: lo spazio avanzato è ripartito in proporzione alla larghezza desiderata
  const sumIdeal = ideal.reduce((sum, w) => sum + w, 0);
  return ideal.map((w) => w + ((spare - sumDemand) * w) / sumIdeal);
}

/** PDF A4 con font Helvetica incorporato (alfabeto latino: accenti italiani inclusi), piè di pagina con numerazione. */
export function renderPdf(report: Report, lang: ReportLang = 'it'): Promise<Buffer> {
  const doc = new PDFDocument({
    size: 'A4',
    margin: MARGIN,
    bufferPages: true,
    info: { Title: pdfSafeText(report.title).replace(/\n/g, ' ').slice(0, 200) },
  });
  const chunks: Buffer[] = [];
  const finished = new Promise<Buffer>((resolve, reject) => {
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  const left = MARGIN;
  const contentWidth = doc.page.width - 2 * MARGIN;
  const top = MARGIN;
  const bottom = doc.page.height - MARGIN - FOOTER_HEIGHT;
  let y = top;

  const newPage = () => {
    doc.addPage();
    y = top;
  };
  const ensure = (height: number) => {
    if (y + height > bottom && y > top) newPage();
  };

  const drawLine = (text: string, x: number, lineY: number, font: string, size: number, color: string) => {
    if (text === '') return;
    doc.font(font).fontSize(size).fillColor(color).text(text, x, lineY, { lineBreak: false });
  };

  /** Paragrafo che può continuare sulle pagine successive (una riga alla volta). */
  const drawParagraph = (text: string, font: string, size: number, color: string, lineHeight: number, width = contentWidth) => {
    doc.font(font).fontSize(size);
    for (const line of wrapText(doc, text, width)) {
      ensure(lineHeight);
      drawLine(line, left, y, font, size, color);
      y += lineHeight;
    }
  };

  const drawHeading = (text: string, keepWithNext: number) => {
    doc.font(BOLD).fontSize(13);
    const lines = wrapText(doc, text, contentWidth);
    const height = lines.length * 17;
    if (y > top) y += 10;
    ensure(height + 5 + keepWithNext);
    for (const line of lines) {
      drawLine(line, left, y, BOLD, 13, '#000000');
      y += 17;
    }
    doc.moveTo(left, y).lineTo(left + contentWidth, y).lineWidth(0.5).strokeColor('#999999').stroke();
    y += 5;
  };

  const drawFields = (rows: [string, string][]) => {
    doc.font(BOLD).fontSize(9);
    const labelWidth = Math.min(Math.max(0, ...rows.map(([label]) => doc.widthOfString(pdfSafeText(label)))) + 10, contentWidth * 0.4);
    const valueWidth = contentWidth - labelWidth;
    for (const [label, value] of rows) {
      doc.font(BOLD).fontSize(9);
      const labelLines = wrapText(doc, label, labelWidth - 6);
      doc.font(REGULAR).fontSize(9);
      const valueLines = wrapText(doc, value, valueWidth);
      const count = Math.max(labelLines.length, valueLines.length);
      for (let i = 0; i < count; i += 1) {
        ensure(12);
        if (labelLines[i] !== undefined) drawLine(labelLines[i], left, y, BOLD, 9, '#000000');
        if (valueLines[i] !== undefined) drawLine(valueLines[i], left + labelWidth, y, REGULAR, 9, '#000000');
        y += 12;
      }
    }
    y += 6;
  };

  /** Calcola il layout di una tabella; `minHeight` è lo spazio di intestazione + prima riga, `draw` la disegna. */
  const prepareTable = (columns: string[], bodyRows: string[][]) => {
    const rows = bodyRows.map((row) => columns.map((_, i) => row[i] ?? ''));
    const widths = columnWidths(doc, columns, rows, contentWidth);
    const lineHeight = 10.5;
    const maxLines = Math.max(1, Math.floor((bottom - top - 2 * CELL_PAD_Y - 2 * lineHeight) / lineHeight));

    const layoutRow = (cells: string[], font: string) => {
      doc.font(font).fontSize(8);
      const wrapped = cells.map((cell, i) => {
        const text = cell.length > MAX_CELL_CHARS ? `${cell.slice(0, MAX_CELL_CHARS)}...` : cell;
        const lines = wrapText(doc, text, widths[i] - 2 * CELL_PAD_X);
        if (lines.length <= maxLines) return lines;
        return [...lines.slice(0, maxLines - 1), `${lines[maxLines - 1].slice(0, -3)}...`];
      });
      const lineCount = Math.max(1, ...wrapped.map((lines) => lines.length));
      return { wrapped, height: lineCount * lineHeight + 2 * CELL_PAD_Y };
    };

    const drawRow = (row: { wrapped: string[][]; height: number }, header: boolean) => {
      if (header) doc.rect(left, y, contentWidth, row.height).fillColor('#eeeeee').fill();
      let x = left;
      row.wrapped.forEach((lines, i) => {
        lines.forEach((line, n) =>
          drawLine(line, x + CELL_PAD_X, y + CELL_PAD_Y + n * lineHeight, header ? BOLD : REGULAR, 8, '#000000'),
        );
        x += widths[i];
      });
      doc.moveTo(left, y + row.height).lineTo(left + contentWidth, y + row.height).lineWidth(0.5).strokeColor('#cccccc').stroke();
      y += row.height;
    };

    const header = layoutRow(columns, BOLD);
    const body = rows.map((cells) => layoutRow(cells, REGULAR));
    const minHeight = header.height + (body[0]?.height ?? 0);
    const draw = () => {
      ensure(minHeight);
      drawRow(header, true);
      for (const row of body) {
        if (y + row.height > bottom) {
          newPage();
          drawRow(header, true);
        }
        drawRow(row, false);
      }
      y += 8;
    };
    return { minHeight, draw };
  };

  drawParagraph(report.title, BOLD, 18, '#000000', 22);
  if (report.subtitle) drawParagraph(report.subtitle, REGULAR, 10, '#555555', 14);
  y += 10;

  // Le tabelle sono misurate prima di disegnare il titolo che le precede, così il titolo non resta solo a fine pagina
  const tables = new Map<ReportBlock, ReturnType<typeof prepareTable>>();
  for (const block of report.blocks) if (block.type === 'table') tables.set(block, prepareTable(block.columns, block.rows));
  const firstChunkHeight = (block: ReportBlock | undefined): number => {
    if (!block) return 0;
    if (block.type === 'table') return tables.get(block)!.minHeight;
    return block.type === 'fields' ? 12 : block.type === 'text' ? 24 : HEADING_KEEP_WITH_NEXT;
  };

  report.blocks.forEach((block, index) => {
    if (block.type === 'heading') drawHeading(block.text, firstChunkHeight(report.blocks[index + 1]));
    else if (block.type === 'fields') drawFields(block.rows);
    else if (block.type === 'table') tables.get(block)!.draw();
    else {
      drawParagraph(block.text, REGULAR, 9, '#000000', 12);
      y += 6;
    }
  });

  // Piè di pagina: titolo a sinistra, "Pagina N / M" a destra, dentro il margine inferiore
  const { count } = doc.bufferedPageRange();
  const footerY = doc.page.height - MARGIN - 10;
  for (let index = 0; index < count; index += 1) {
    doc.switchToPage(index);
    const label = `${PAGE_LABEL[lang]} ${index + 1} / ${count}`;
    doc.font(REGULAR).fontSize(8);
    const labelWidth = doc.widthOfString(label);
    const titleLines = wrapText(doc, report.title, contentWidth - labelWidth - 20);
    const title = titleLines.length > 1 ? `${titleLines[0].slice(0, -3)}...` : (titleLines[0] ?? '');
    drawLine(title, left, footerY, REGULAR, 8, '#777777');
    drawLine(label, left + contentWidth - labelWidth, footerY, REGULAR, 8, '#777777');
  }

  doc.end();
  return finished;
}
