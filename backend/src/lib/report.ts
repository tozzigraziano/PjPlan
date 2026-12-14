// Modello neutro dei report (progetto, task, risorsa) e relativi renderer: HTML (per le email) e Markdown (il PDF è in lib/pdf.ts).
// I builder in services/reports.ts producono un `Report`; qui non c'è accesso al DB.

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
