// Serializzazione CSV (RFC 4180) con BOM UTF-8 (Excel apre correttamente gli accenti).
export type CsvValue = string | number | boolean | null;

const FORMULA_PREFIX = /^[=+\-@\t\r]/;

function csvCell(value: CsvValue): string {
  if (value === null) return '';
  if (typeof value !== 'string') return String(value);
  // Neutralizza le celle che Excel interpreterebbe come formule (CSV injection)
  const safe = FORMULA_PREFIX.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function toCsv(columns: string[], rows: CsvValue[][]): string {
  const lines = [columns, ...rows].map((row) => row.map(csvCell).join(','));
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}
