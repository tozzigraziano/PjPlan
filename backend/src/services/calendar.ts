// Caricamento dal DB del calendario di disponibilità di una risorsa (input della logica pura in lib/capacity).
import type { Prisma, PrismaClient } from '@prisma/client';
import { z } from 'zod';
import type { Env } from '../config/env';
import type { ResourceCalendar } from '../lib/capacity';
import { timeToMinutes, toDbDate, toISODate } from '../lib/dates';
import { nationalHolidays } from '../lib/holidays';

export type Db = PrismaClient | Prisma.TransactionClient;

export const DEFAULT_WORKING_DAYS = [1, 2, 3, 4, 5];
export const DEFAULT_COUNTRY_SETTING = 'default_country';

export const workingDaysSchema = z
  .array(z.number().int().min(0).max(6))
  .max(7)
  .refine((days) => new Set(days).size === days.length, 'working_days must not contain duplicates');

export function parseWorkingDays(value: unknown): number[] {
  const parsed = workingDaysSchema.safeParse(value);
  return parsed.success ? parsed.data : DEFAULT_WORKING_DAYS;
}

/** Paese delle festività di default: setting "default_country" (valore JSON es. "IT"), altrimenti DEFAULT_COUNTRY. */
export async function getDefaultCountry(db: Db, env: Pick<Env, 'DEFAULT_COUNTRY'>): Promise<string> {
  const setting = await db.setting.findUnique({ where: { key: DEFAULT_COUNTRY_SETTING } });
  const value = setting?.value;
  if (typeof value === 'string' && /^[A-Za-z]{2}$/.test(value.trim())) return value.trim().toUpperCase();
  return env.DEFAULT_COUNTRY;
}

/** Durata in ore di un permesso (start_time/end_time @db.Time). */
export function permitDurationHours(startTime: Date, endTime: Date): number {
  return Math.max(0, (timeToMinutes(endTime) - timeToMinutes(startTime)) / 60);
}

/**
 * Festività applicabili nell'intervallo: nazionali del paese di default + festività locali con
 * country_code nullo o uguale al paese di default. Quelle con plant_id valgono solo per quella sede.
 */
export async function loadHolidays(db: Db, country: string, from: string, to: string) {
  const holidays = new Set<string>();
  const startYear = Number(from.slice(0, 4));
  const endYear = Number(to.slice(0, 4));
  for (let year = startYear; year <= endYear; year++) {
    for (const holiday of nationalHolidays(country, year) ?? []) {
      if (holiday.date >= from && holiday.date <= to) holidays.add(holiday.date);
    }
  }
  const locals = await db.localHoliday.findMany({
    where: {
      date: { gte: toDbDate(from), lte: toDbDate(to) },
      OR: [{ countryCode: null }, { countryCode: country }],
    },
    select: { date: true, plantId: true },
  });
  const plantHolidays = new Map<number, Set<string>>();
  for (const local of locals) {
    const date = toISODate(local.date);
    if (local.plantId === null) {
      holidays.add(date);
    } else {
      if (!plantHolidays.has(local.plantId)) plantHolidays.set(local.plantId, new Set());
      plantHolidays.get(local.plantId)!.add(date);
    }
  }
  return { holidays, plantHolidays };
}

/** Calendario della risorsa tra from e to (estremi inclusi); null se la risorsa non esiste. */
export async function loadResourceCalendar(
  db: Db,
  env: Pick<Env, 'DEFAULT_COUNTRY'>,
  resourceId: number,
  from: string,
  to: string,
): Promise<ResourceCalendar | null> {
  const resource = await db.resource.findUnique({
    where: { id: resourceId },
    select: { hoursPerDay: true, workingDays: true },
  });
  if (!resource) return null;

  const fromDate = toDbDate(from);
  const toDate = toDbDate(to);
  const overlapping = { resourceId, startDate: { lte: toDate }, endDate: { gte: fromDate } };
  const country = await getDefaultCountry(db, env);
  const absences = await db.absence.findMany({
    where: { ...overlapping, approved: true },
    select: { startDate: true, endDate: true },
  });
  const permits = await db.permit.findMany({
    where: { resourceId, approved: true, date: { gte: fromDate, lte: toDate } },
    select: { date: true, startTime: true, endTime: true },
  });
  const travelBlocks = await db.resourceTravelBlock.findMany({
    where: overlapping,
    select: { startDate: true, endDate: true },
  });
  const { holidays, plantHolidays } = await loadHolidays(db, country, from, to);

  return {
    hoursPerDay: resource.hoursPerDay,
    workingDays: parseWorkingDays(resource.workingDays),
    holidays,
    plantHolidays,
    absences: absences.map((a) => ({ startDate: toISODate(a.startDate), endDate: toISODate(a.endDate) })),
    permits: permits.map((p) => ({ date: toISODate(p.date), hours: permitDurationHours(p.startTime, p.endTime) })),
    travelBlocks: travelBlocks.map((b) => ({ startDate: toISODate(b.startDate), endDate: toISODate(b.endDate) })),
  };
}
