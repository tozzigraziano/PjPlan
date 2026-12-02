// Utilità per date di calendario (colonne @db.Date) e orari (colonne @db.Time).
// Le date sono gestite come stringhe ISO "YYYY-MM-DD" interpretate in UTC: nessun fuso orario coinvolto.

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/;
const MS_PER_DAY = 86_400_000;

export function isValidISODate(value: string): boolean {
  const match = DATE_RE.exec(value);
  if (!match) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** Converte "YYYY-MM-DD" nel Date (mezzanotte UTC) usato da Prisma per le colonne @db.Date. */
export function toDbDate(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

export function toISODate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDays(date: string, days: number): string {
  return toISODate(new Date(toDbDate(date).getTime() + days * MS_PER_DAY));
}

/** Giorno della settimana con la convenzione di resources.working_days: 0 = domenica ... 6 = sabato. */
export function dayOfWeek(date: string): number {
  return toDbDate(date).getUTCDay();
}

/** Numero di giorni di calendario tra due date, estremi inclusi. */
export function daysBetweenInclusive(start: string, end: string): number {
  return Math.round((toDbDate(end).getTime() - toDbDate(start).getTime()) / MS_PER_DAY) + 1;
}

export function eachDay(start: string, end: string): string[] {
  const days: string[] = [];
  for (let current = start; current <= end; current = addDays(current, 1)) days.push(current);
  return days;
}

export function rangesOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  return aStart <= bEnd && bStart <= aEnd;
}

export function isValidTime(value: string): boolean {
  return TIME_RE.test(value);
}

/** Converte "HH:MM[:SS]" nel Date (1970-01-01, UTC) usato da Prisma per le colonne @db.Time. */
export function toDbTime(value: string): Date {
  const [, hh, mm, ss = '00'] = TIME_RE.exec(value)!;
  return new Date(`1970-01-01T${hh}:${mm}:${ss}.000Z`);
}

export function formatTime(date: Date): string {
  return date.toISOString().slice(11, 16);
}

/** Minuti dalla mezzanotte di un valore @db.Time. */
export function timeToMinutes(date: Date): number {
  return date.getUTCHours() * 60 + date.getUTCMinutes() + date.getUTCSeconds() / 60;
}
