import { z } from 'zod';
import { isValidISODate, isValidTime } from './dates';

export const idSchema = z.number().int().positive();
export const paramIdSchema = z.coerce.number().int().positive();
export const idParamSchema = z.object({ id: paramIdSchema });

export const emailSchema = z.string().trim().toLowerCase().pipe(z.email().max(254));

/** Data di calendario "YYYY-MM-DD". */
export const dateSchema = z.string().refine(isValidISODate, 'Expected a valid date (YYYY-MM-DD)');
/** Orario "HH:MM" (o "HH:MM:SS"). */
export const timeSchema = z.string().refine(isValidTime, 'Expected a valid time (HH:MM)');

export const nameSchema = z.string().trim().min(1).max(200);
export const textSchema = (max = 5000) => z.string().trim().max(max).nullable();
export const markdownSchema = z.string().max(100_000).nullable();
export const hoursSchema = z.number().finite().min(0).max(1_000_000);
export const sortOrderSchema = z.number().int().min(-1_000_000).max(1_000_000);
/** Ore allocate in uno slot (> 0) e percentuale di carico della risorsa sullo slot (1-100). */
export const allocatedHoursSchema = z.number().finite().gt(0).max(100_000);
export const loadPctSchema = z.number().int().min(1).max(100);
/** Straordinario dichiarato per giorno utile di uno slot (0-24 h; il limite sulla capacità del giorno è nella valutazione). */
export const overtimeHoursSchema = z.number().finite().min(0).max(24);
export const latSchema = z.number().min(-90).max(90).nullable();
export const lngSchema = z.number().min(-180).max(180).nullable();
export const countryCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{2}$/, 'Expected an ISO 3166-1 alpha-2 country code');

/** Body di PUT .../order */
export const orderSchema = z.strictObject({ sort_order: sortOrderSchema });

/** Booleano in query string ("true" / "false"). */
export const queryBooleanSchema = z.enum(['true', 'false']).transform((value) => value === 'true');
