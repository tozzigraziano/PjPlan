/** "" → null, altrimenti il numero (virgola decimale ammessa; NaN → null). */
export function numberOrNull(value: string): number | null {
  if (value.trim() === '') return null;
  const parsed = Number(value.replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : null;
}

/** Testo senza spazi esterni, oppure null se vuoto (il backend usa null per "nessun valore"). */
export const textOrNull = (value: string): string | null => (value.trim() === '' ? null : value.trim());
