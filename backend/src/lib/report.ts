// Modello neutro dei report (progetto, task, risorsa) e relativi renderer: PDF, HTML (per le email) e Markdown.
// I builder in services/reports.ts producono un `Report`; qui non c'è accesso al DB.
import PDFDocument from 'pdfkit';

export type ReportBlock =
  | { type: 'heading'; text: string }
  | { type: 'fields'; rows: [label: string, value: string][] }
  | { type: 'table'; columns: string[]; rows: string[][] }
  | { type: 'text'; text: string };

export interface Report {
  title: string;
  subtitle?: string;
  blocks: ReportBlock[];
}

export type ReportLang = 'it' | 'en';

const escapeHtml = (value: string): string =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const oneLine = (value: string): string => value.replace(/\s*\r?\n\s*/g, ' ').trim();

export function renderMarkdown(report: Report): string {
  const lines: string[] = [`# ${oneLine(report.title)}`, ''];
  if (report.subtitle) lines.push(`_${oneLine(report.subtitle)}_`, '');
  for (const block of report.blocks) {
    if (block.type === 'heading') {
      lines.push(`## ${oneLine(block.text)}`, '');
    } else if (block.type === 'fields') {
      for (const [label, value] of block.rows) lines.push(`- **${oneLine(label)}:** ${oneLine(value)}`);
      lines.push('');
    } else if (block.type === 'table') {
      const cell = (value: string) => oneLine(value).replace(/\|/g, '\\|');
      lines.push(`| ${block.columns.map(cell).join(' | ')} |`, `| ${block.columns.map(() => '---').join(' | ')} |`);
      for (const row of block.rows) lines.push(`| ${row.map(cell).join(' | ')} |`);
      lines.push('');
    } else {
      lines.push(block.text, '');
    }
  }
  return `${lines.join('\n').trimEnd()}\n`;
}

/** Frammento HTML autonomo (stili inline) da incollare nel corpo di un'email. */
export function renderHtml(report: Report): string {
  const cell = 'border:1px solid #cccccc;padding:4px 8px;text-align:left;vertical-align:top;';
  const parts: string[] = [`<h1 style="font-size:20px;margin:0 0 4px;">${escapeHtml(report.title)}</h1>`];
  if (report.subtitle) parts.push(`<p style="color:#555555;margin:0 0 12px;">${escapeHtml(report.subtitle)}</p>`);
  for (const block of report.blocks) {
    if (block.type === 'heading') {
      parts.push(`<h2 style="font-size:16px;margin:16px 0 6px;">${escapeHtml(block.text)}</h2>`);
    } else if (block.type === 'fields') {
      const rows = block.rows
        .map(
          ([label, value]) =>
            `<tr><th style="${cell}background:#f3f3f3;">${escapeHtml(label)}</th><td style="${cell}">${escapeHtml(value)}</td></tr>`,
        )
        .join('');
      parts.push(`<table style="border-collapse:collapse;font-size:13px;">${rows}</table>`);
    } else if (block.type === 'table') {
      const head = block.columns.map((c) => `<th style="${cell}background:#f3f3f3;">${escapeHtml(c)}</th>`).join('');
      const body = block.rows
        .map((row) => `<tr>${row.map((c) => `<td style="${cell}">${escapeHtml(c)}</td>`).join('')}</tr>`)
        .join('');
      parts.push(`<table style="border-collapse:collapse;font-size:13px;"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`);
    } else {
      parts.push(`<p style="font-size:13px;">${escapeHtml(block.text).replace(/\n/g, '<br>')}</p>`);
    }
  }
  return `<div style="font-family:Arial,Helvetica,sans-serif;color:#222222;">${parts.join('\n')}</div>`;
}

const PDF_MARGIN = 40;
const MAX_PDF_CELL = 600;

/** PDF A4 con font Helvetica incorporato (alfabeto latino: accenti italiani inclusi). */
export function renderPdf(report: Report): Promise<Buffer> {
  const doc = new PDFDocument({ size: 'A4', margin: PDF_MARGIN, info: { Title: report.title.slice(0, 200) } });
  const chunks: Buffer[] = [];
  const finished = new Promise<Buffer>((resolve, reject) => {
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  const left = doc.page.margins.left;
  const contentWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
  const bottom = () => doc.page.height - doc.page.margins.bottom;

  const ensureSpace = (height: number) => {
    if (doc.y + height > bottom()) doc.addPage();
  };

  const drawTable = (columns: string[], rows: string[][]) => {
    const weights = columns.map((column, i) =>
      Math.min(40, Math.max(6, column.length, ...rows.map((row) => (row[i] ?? '').length))),
    );
    const total = weights.reduce((sum, w) => sum + w, 0);
    const widths = weights.map((w) => (w / total) * contentWidth);

    const drawRow = (cells: string[], header: boolean) => {
      const texts = cells.map((cell) => (cell.length > MAX_PDF_CELL ? `${cell.slice(0, MAX_PDF_CELL)}...` : cell));
      doc.font(header ? 'Helvetica-Bold' : 'Helvetica').fontSize(8);
      const height = Math.max(...texts.map((text, i) => doc.heightOfString(text, { width: widths[i] - 6 }))) + 6;
      if (doc.y + height > bottom()) {
        doc.addPage();
        if (!header) drawRow(columns, true);
      }
      const y = doc.y;
      if (header) doc.rect(left, y, contentWidth, height).fill('#eeeeee');
      doc.fillColor('#000000');
      let x = left;
      texts.forEach((text, i) => {
        doc.text(text, x + 3, y + 3, { width: widths[i] - 6 });
        x += widths[i];
      });
      doc.moveTo(left, y + height).lineTo(left + contentWidth, y + height).strokeColor('#cccccc').lineWidth(0.5).stroke();
      doc.x = left;
      doc.y = y + height;
    };

    drawRow(columns, true);
    for (const row of rows) drawRow(row, false);
    doc.moveDown(0.5);
  };

  doc.font('Helvetica-Bold').fontSize(18).fillColor('#000000').text(report.title, left, doc.y, { width: contentWidth });
  if (report.subtitle) doc.font('Helvetica').fontSize(10).fillColor('#555555').text(report.subtitle, { width: contentWidth });
  doc.moveDown(0.8);

  for (const block of report.blocks) {
    if (block.type === 'heading') {
      ensureSpace(40);
      doc.font('Helvetica-Bold').fontSize(13).fillColor('#000000').text(block.text, left, doc.y, { width: contentWidth });
      doc.moveDown(0.3);
    } else if (block.type === 'fields') {
      for (const [label, value] of block.rows) {
        ensureSpace(16);
        doc.font('Helvetica-Bold').fontSize(9).fillColor('#000000').text(`${label}: `, left, doc.y, { continued: true, width: contentWidth });
        doc.font('Helvetica').text(value);
      }
      doc.moveDown(0.5);
    } else if (block.type === 'table') {
      drawTable(block.columns, block.rows);
    } else {
      doc.font('Helvetica').fontSize(9).fillColor('#000000').text(block.text, left, doc.y, { width: contentWidth });
      doc.moveDown(0.5);
    }
  }

  doc.end();
  return finished;
}
