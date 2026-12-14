// Orchestrazione DB della logica slot (lib/capacity): carica calendario e slot concorrenti della risorsa.
import type { Env } from '../config/env';
import {
  evaluateSlot,
  slotCapacity,
  type ExistingSlot,
  type SlotEvaluation,
  type SlotIssue,
  type SlotParams,
} from '../lib/capacity';
import { daysBetweenInclusive, toDbDate, toISODate } from '../lib/dates';
import { unprocessable } from '../lib/errors';
import type { LocationType } from '@prisma/client';
import { loadResourceCalendar, type Db } from './calendar';

/** Limite di sicurezza sulla lunghezza di uno slot (giorni di calendario). */
export const MAX_SLOT_DAYS = 1096;

export interface SlotCheckInput {
  resourceId: number;
  params: SlotParams;
  /** Se assente si assume la piena capacità dello slot. */
  allocatedHours?: number;
  locationType: LocationType;
  excludeSlotId?: number;
}

export interface SlotCheckResult {
  evaluation: SlotEvaluation;
  allocatedHours: number;
}

export function assertSlotRange(startDate: string, endDate: string): void {
  if (startDate > endDate) throw unprocessable('start_date must be on or before end_date', 'INVALID_DATE_RANGE');
  if (daysBetweenInclusive(startDate, endDate) > MAX_SLOT_DAYS) {
    throw unprocessable(`A slot cannot span more than ${MAX_SLOT_DAYS} days`, 'SLOT_RANGE_TOO_LONG');
  }
}

async function requireCalendar(db: Db, env: Pick<Env, 'DEFAULT_COUNTRY'>, resourceId: number, from: string, to: string) {
  const calendar = await loadResourceCalendar(db, env, resourceId, from, to);
  if (!calendar) throw unprocessable('resource_id does not reference an existing resource', 'INVALID_RESOURCE');
  return calendar;
}

/** Capacità (ore) di uno slot con il calendario attuale della risorsa. */
export async function computeSlotCapacity(
  db: Db,
  env: Pick<Env, 'DEFAULT_COUNTRY'>,
  resourceId: number,
  params: SlotParams,
): Promise<number> {
  const calendar = await requireCalendar(db, env, resourceId, params.startDate, params.endDate);
  return slotCapacity(params, calendar);
}

/** Valuta uno slot candidato rispetto al calendario della risorsa e agli altri suoi slot. */
export async function checkSlot(db: Db, env: Pick<Env, 'DEFAULT_COUNTRY'>, input: SlotCheckInput): Promise<SlotCheckResult> {
  const { resourceId, params } = input;
  assertSlotRange(params.startDate, params.endDate);

  const others = await db.allocationSlot.findMany({
    where: {
      resourceId,
      startDate: { lte: toDbDate(params.endDate) },
      endDate: { gte: toDbDate(params.startDate) },
      ...(input.excludeSlotId !== undefined ? { id: { not: input.excludeSlotId } } : {}),
    },
    include: { task: { select: { plantId: true } } },
  });
  const otherSlots: ExistingSlot[] = others.map((slot) => ({
    id: slot.id,
    startDate: toISODate(slot.startDate),
    endDate: toISODate(slot.endDate),
    allocatedHours: slot.allocatedHours,
    loadPct: slot.loadPct,
    overtimeHoursPerDay: slot.overtimeHoursPerDay,
    allowSaturday: slot.allowSaturday,
    allowSunday: slot.allowSunday,
    allowHolidays: slot.allowHolidays,
    plantId: slot.task.plantId,
  }));

  // Il calendario copre anche l'intera estensione degli slot sovrapposti (servono per distribuirne le ore)
  const from = otherSlots.reduce((min, slot) => (slot.startDate < min ? slot.startDate : min), params.startDate);
  const to = otherSlots.reduce((max, slot) => (slot.endDate > max ? slot.endDate : max), params.endDate);
  const calendar = await requireCalendar(db, env, resourceId, from, to);

  const allocatedHours = input.allocatedHours ?? slotCapacity(params, calendar);
  const evaluation = evaluateSlot({
    slot: params,
    allocatedHours,
    calendar,
    locationType: input.locationType,
    otherSlots,
  });
  return { evaluation, allocatedHours };
}

/** Gli errori della valutazione sono bloccanti: 422 con il codice del primo errore. */
export function assertNoSlotErrors(evaluation: SlotEvaluation): void {
  if (evaluation.errors.length === 0) return;
  const [first] = evaluation.errors;
  throw unprocessable(evaluation.errors.map((error) => error.message).join('; '), first.code);
}

export function overAllocationWarning(plannedHours: number, allocatedHours: number): SlotIssue | null {
  if (allocatedHours <= plannedHours + 1e-6) return null;
  return {
    code: 'TASK_OVER_ALLOCATED',
    message: `The task has ${allocatedHours} allocated hours, more than its ${plannedHours} planned hours`,
  };
}
