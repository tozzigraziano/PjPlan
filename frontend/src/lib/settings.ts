/** Cartelle consentite: una per riga nella textarea, senza righe vuote né doppioni. */
export function rootsFromText(text: string): string[] {
  const roots: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    const root = line.trim();
    if (root && !roots.includes(root)) roots.push(root);
  }
  return roots;
}

export const rootsToText = (roots: readonly string[]): string => roots.join('\n');

export const MIN_DAILY_HOURS = 0.5;
export const MAX_DAILY_HOURS = 24;

/** Ore giornaliere digitate (virgola decimale ammessa): numero tra 0,5 e 24, altrimenti null. */
export function parseDailyHours(text: string): number | null {
  const trimmed = text.trim();
  if (!/^(\d+([.,]\d*)?|[.,]\d+)$/.test(trimmed)) return null;
  const value = Number(trimmed.replace(',', '.'));
  return value >= MIN_DAILY_HOURS && value <= MAX_DAILY_HOURS ? value : null;
}
