import type { OfferLine } from '../api/types';

const round2 = (value: number): number => Math.round((value + Number.EPSILON) * 100) / 100;

/** Costo di una riga d'offerta: ore stimate × costo unitario (arrotondato a 2 decimali). */
export const lineCost = (line: Pick<OfferLine, 'estimated_hours' | 'unit_cost'>): number =>
  round2(line.estimated_hours * line.unit_cost);

/** Totali dell'offerta (come il backend: ore e costo sommati sulle righe). */
export function offerTotals(lines: readonly Pick<OfferLine, 'estimated_hours' | 'unit_cost'>[]): { hours: number; cost: number } {
  return {
    hours: round2(lines.reduce((sum, line) => sum + line.estimated_hours, 0)),
    cost: round2(lines.reduce((sum, line) => sum + line.estimated_hours * line.unit_cost, 0)),
  };
}

export function formatMoney(value: number, lang: string): string {
  return new Intl.NumberFormat(lang === 'it' ? 'it-IT' : 'en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
}
