import type { Offer, OfferLine } from '../api/types';
import { formatDate } from './dates';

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

/** Periodo di esecuzione dell'offerta ("inizio – fine"; la data mancante è "…"). */
export function executionPeriod(offer: Pick<Offer, 'execution_start' | 'execution_end'>, lang: string): string {
  if (!offer.execution_start && !offer.execution_end) return '';
  const part = (date: string | null) => (date ? formatDate(date, lang) : '…');
  return `${part(offer.execution_start)} – ${part(offer.execution_end)}`;
}
