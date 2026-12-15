// Ore giornaliere per tipo di esecuzione (setting `task_daily_hours`): servono a stimare in giorni la durata di un task.
import { z } from 'zod';
import type { Db } from './calendar';

export const TASK_DAILY_HOURS_SETTING = 'task_daily_hours';

export const LOCATION_TYPES = ['sede', 'remoto', 'cliente'] as const;
export type DailyHoursByLocation = Record<(typeof LOCATION_TYPES)[number], number>;

export const DEFAULT_TASK_DAILY_HOURS: DailyHoursByLocation = { sede: 8, remoto: 8, cliente: 10 };

const hoursSchema = z.number().min(0.5).max(24);
export const dailyHoursSchema = z.strictObject({ sede: hoursSchema, remoto: hoursSchema, cliente: hoursSchema });

/** Valore salvato se valido, altrimenti i default (8 sede, 8 remoto, 10 presso cliente). */
export function parseDailyHours(value: unknown): DailyHoursByLocation {
  const parsed = dailyHoursSchema.safeParse(value);
  return parsed.success ? parsed.data : DEFAULT_TASK_DAILY_HOURS;
}

export async function getTaskDailyHours(db: Db): Promise<{ value: DailyHoursByLocation; isDefault: boolean }> {
  const row = await db.setting.findUnique({ where: { key: TASK_DAILY_HOURS_SETTING } });
  const parsed = dailyHoursSchema.safeParse(row?.value);
  return parsed.success ? { value: parsed.data, isDefault: false } : { value: DEFAULT_TASK_DAILY_HOURS, isDefault: true };
}
