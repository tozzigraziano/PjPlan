// Date di calendario come stringhe ISO "YYYY-MM-DD" (come l'API): l'aritmetica usa UTC, senza fusi orari.
import type { ISODate } from '../api/types';

const MS_PER_DAY = 86_400_000;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const toUTC = (date: ISODate): Date => new Date(`${date}T00:00:00.000Z`);
const fromUTC = (date: Date): ISODate => date.toISOString().slice(0, 10);

export const isISODate = (value: string): boolean =>
  DATE_RE.test(value) && !Number.isNaN(toUTC(value).getTime()) && fromUTC(toUTC(value)) === value;

/** Data odierna nel fuso locale dell'utente. */
export function todayISO(now: Date = new Date()): ISODate {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function addDays(date: ISODate, days: number): ISODate {
  return fromUTC(new Date(toUTC(date).getTime() + days * MS_PER_DAY));
}

/** Differenza in giorni (b - a). */
export function diffDays(a: ISODate, b: ISODate): number {
  return Math.round((toUTC(b).getTime() - toUTC(a).getTime()) / MS_PER_DAY);
}

/** Giorni di calendario tra due date, estremi inclusi. */
export function daysInclusive(start: ISODate, end: ISODate): number {
  return diffDays(start, end) + 1;
}

/** 0 = domenica ... 6 = sabato (stessa convenzione di resources.working_days). */
export function dayOfWeek(date: ISODate): number {
  return toUTC(date).getUTCDay();
}

/** Lunedì della settimana della data. */
export function startOfWeek(date: ISODate): ISODate {
  const dow = dayOfWeek(date);
  return addDays(date, dow === 0 ? -6 : 1 - dow);
}

export function startOfMonth(date: ISODate): ISODate {
  return `${date.slice(0, 7)}-01`;
}

export function addMonths(date: ISODate, months: number): ISODate {
  const d = toUTC(startOfMonth(date));
  d.setUTCMonth(d.getUTCMonth() + months);
  return fromUTC(d);
}

export function endOfMonth(date: ISODate): ISODate {
  return addDays(addMonths(date, 1), -1);
}

export function eachDay(start: ISODate, end: ISODate): ISODate[] {
  const days: ISODate[] = [];
  for (let current = start; current <= end; current = addDays(current, 1)) days.push(current);
  return days;
}

export function rangesOverlap(aStart: ISODate, aEnd: ISODate, bStart: ISODate, bEnd: ISODate): boolean {
  return aStart <= bEnd && bStart <= aEnd;
}

export const minDate = (a: ISODate, b: ISODate): ISODate => (a < b ? a : b);
export const maxDate = (a: ISODate, b: ISODate): ISODate => (a > b ? a : b);

/** Numero ISO della settimana (lunedì come primo giorno). */
export function isoWeek(date: ISODate): number {
  const d = toUTC(date);
  const dow = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dow);
  const yearStart = Date.UTC(d.getUTCFullYear(), 0, 1);
  return Math.ceil(((d.getTime() - yearStart) / MS_PER_DAY + 1) / 7);
}

const locale = (lang: string) => (lang === 'it' ? 'it-IT' : 'en-GB');

export function formatDate(date: ISODate | null | undefined, lang: string, options?: Intl.DateTimeFormatOptions): string {
  if (!date) return '—';
  return new Intl.DateTimeFormat(locale(lang), { timeZone: 'UTC', ...(options ?? { dateStyle: 'medium' }) }).format(
    toUTC(date),
  );
}

export function formatDateTime(timestamp: string | null | undefined, lang: string): string {
  if (!timestamp) return '—';
  return new Intl.DateTimeFormat(locale(lang), { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(timestamp));
}

export function formatHours(hours: number, lang: string): string {
  return new Intl.NumberFormat(locale(lang), { maximumFractionDigits: 2 }).format(hours);
}
