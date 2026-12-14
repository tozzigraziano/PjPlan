/**
 * Logica pura degli allocation_slots (specifica, sezione 6): giorni utili, capacità, conflitti.
 *
 * Semantica dei giorni (documentata anche in .github/copilot-instructions.md):
 * - Un giorno è lavorativo se il suo giorno della settimana (0 = domenica ... 6 = sabato, come
 *   resources.working_days) è tra i giorni lavorativi della risorsa, oppure se è sabato con
 *   allow_saturday / domenica con allow_sunday. Gli override valgono solo per lo slot: i giorni
 *   lavorativi della risorsa non vengono mai modificati.
 * - Una festività (nazionale del paese di default + festività locali applicabili) esclude il giorno,
 *   salvo allow_holidays (che rende utilizzabile la festività solo se il giorno è comunque lavorativo).
 * - Un'assenza approvata esclude sempre il giorno; un permesso approvato riduce la capacità del giorno
 *   delle sue ore.
 * - Capacità di un giorno per lo slot = max(0, hours_per_day - ore di permesso) * load_pct / 100 + straordinario
 *   dichiarato dello slot (overtime_hours_per_day, solo nei giorni utili: non rende utilizzabile un giorno senza
 *   capacità normale).
 * - Sovraccarico della risorsa in un giorno: somma delle ore degli slot attivi quel giorno > capacità normale
 *   della risorsa (hours_per_day - permessi) + somma dello straordinario dichiarato dagli slot attivi quel
 *   giorno. La semplice sovrapposizione di slot non è mai un avviso: conta solo il superamento della capacità.
 * - Le ore di uno slot si distribuiscono sui suoi giorni utili in proporzione alla capacità di ciascun
 *   giorno (cioè in modo uniforme quando non ci sono permessi).
 */
import { dayOfWeek, eachDay } from './dates';
import { round2 } from './progress';

export const EPSILON = 1e-6;

export interface DateRange {
  startDate: string;
  endDate: string;
}

export interface ResourceCalendar {
  hoursPerDay: number;
  workingDays: readonly number[];
  /** Festività valide per tutte le sedi (nazionali + locali senza plant_id). */
  holidays: ReadonlySet<string>;
  /** Festività locali legate a una sede: valgono solo per gli slot di task in quella sede. */
  plantHolidays?: ReadonlyMap<number, ReadonlySet<string>>;
  /** Solo assenze approvate. */
  absences: readonly DateRange[];
  /** Solo permessi approvati, con la durata in ore. */
  permits: readonly { date: string; hours: number }[];
  travelBlocks: readonly DateRange[];
}

export interface SlotParams extends DateRange {
  loadPct: number;
  allowSaturday: boolean;
  allowSunday: boolean;
  allowHolidays: boolean;
  /** Sede del task (per le festività locali di sede). */
  plantId?: number | null;
  /** Straordinario dichiarato per ogni giorno utile dello slot (default 0). */
  overtimeHoursPerDay?: number;
}

export type DayStatus = 'usable' | 'non_working' | 'holiday' | 'absence' | 'no_capacity';

export interface SlotDay {
  date: string;
  status: DayStatus;
  /** Capacità totale del giorno per lo slot: normale + straordinario. */
  capacity: number;
  /** Parte di straordinario inclusa in `capacity` (0 nei giorni non utili). */
  overtime: number;
  travelBlocked: boolean;
}

/** Limite fisico di ore per giorno (capacità normale dello slot + straordinario). */
export const MAX_DAY_HOURS = 24;

export interface ExistingSlot extends SlotParams {
  id: number;
  allocatedHours: number;
}

export interface SlotIssue {
  code: string;
  message: string;
  dates?: string[];
  slot_ids?: number[];
}

export interface SlotEvaluation {
  usable_days: number;
  /** Capacità dello slot, straordinario incluso. */
  capacity_hours: number;
  /** Capacità normale dello slot (senza straordinario). */
  normal_capacity_hours: number;
  /** Ore di straordinario incluse in capacity_hours. */
  overtime_hours: number;
  /** Errori bloccanti (HTTP 422): lo slot non può essere salvato. */
  errors: SlotIssue[];
  /** Avvisi non bloccanti: lo slot si salva e i conflitti vengono evidenziati. */
  warnings: SlotIssue[];
}

const inRanges = (date: string, ranges: readonly DateRange[]): boolean =>
  ranges.some((range) => range.startDate <= date && date <= range.endDate);

export function permitHoursOn(calendar: ResourceCalendar, date: string): number {
  return calendar.permits.reduce((sum, permit) => (permit.date === date ? sum + permit.hours : sum), 0);
}

/** Ore disponibili della risorsa in un giorno lavorabile (al netto dei permessi). */
export function resourceDayCapacity(calendar: ResourceCalendar, date: string): number {
  return Math.max(0, calendar.hoursPerDay - permitHoursOn(calendar, date));
}

export function isHoliday(calendar: ResourceCalendar, date: string, plantId?: number | null): boolean {
  if (calendar.holidays.has(date)) return true;
  return plantId != null && (calendar.plantHolidays?.get(plantId)?.has(date) ?? false);
}

export function computeSlotDays(slot: SlotParams, calendar: ResourceCalendar): SlotDay[] {
  const overtime = Math.max(0, slot.overtimeHoursPerDay ?? 0);
  return eachDay(slot.startDate, slot.endDate).map((date): SlotDay => {
    const dow = dayOfWeek(date);
    const travelBlocked = inRanges(date, calendar.travelBlocks);
    const unusable = (status: DayStatus): SlotDay => ({ date, status, capacity: 0, overtime: 0, travelBlocked });
    const working =
      calendar.workingDays.includes(dow) || (dow === 6 && slot.allowSaturday) || (dow === 0 && slot.allowSunday);
    if (!working) return unusable('non_working');
    if (!slot.allowHolidays && isHoliday(calendar, date, slot.plantId)) return unusable('holiday');
    if (inRanges(date, calendar.absences)) return unusable('absence');
    const normal = (resourceDayCapacity(calendar, date) * slot.loadPct) / 100;
    if (normal <= EPSILON) return unusable('no_capacity');
    return { date, status: 'usable', capacity: normal + overtime, overtime, travelBlocked };
  });
}

export function summarizeDays(days: readonly SlotDay[]): {
  usableDays: number;
  capacityHours: number;
  normalCapacityHours: number;
  overtimeHours: number;
} {
  const usable = days.filter((day) => day.status === 'usable');
  const overtime = usable.reduce((sum, day) => sum + day.overtime, 0);
  const total = usable.reduce((sum, day) => sum + day.capacity, 0);
  return {
    usableDays: usable.length,
    capacityHours: round2(total),
    normalCapacityHours: round2(total - overtime),
    overtimeHours: round2(overtime),
  };
}

/**
 * Carico di una risorsa per giorno: per ogni slot attivo (ore > 0) in quel giorno le sue ore e lo
 * straordinario che dichiara per quel giorno.
 */
export type DayLoadEntry = { hours: number; overtime: number };

/** Capacità della risorsa in un giorno: normale (al netto dei permessi) + straordinario degli slot attivi. */
export function dayLoadCapacity(calendar: ResourceCalendar, date: string, entries: readonly DayLoadEntry[]): number {
  return resourceDayCapacity(calendar, date) + entries.reduce((sum, entry) => sum + entry.overtime, 0);
}

/** Aggiunge al carico per giorno le ore di uno slot (giorni utili con ore > 0). */
export function addSlotLoad(
  load: Map<string, DayLoadEntry[]>,
  days: readonly SlotDay[],
  allocatedHours: number,
): void {
  const overtimeByDate = new Map(days.map((day) => [day.date, day.overtime]));
  for (const [date, hours] of distributeHours(days, allocatedHours)) {
    if (hours <= EPSILON) continue;
    load.set(date, [...(load.get(date) ?? []), { hours, overtime: overtimeByDate.get(date) ?? 0 }]);
  }
}

/** Giorni in cui la somma delle ore supera la capacità della risorsa (con lo straordinario dichiarato). */
export function overloadedDates(calendar: ResourceCalendar, load: ReadonlyMap<string, readonly DayLoadEntry[]>): string[] {
  return [...load]
    .filter(([date, entries]) => {
      const total = entries.reduce((sum, entry) => sum + entry.hours, 0);
      return total > dayLoadCapacity(calendar, date, entries) + EPSILON;
    })
    .map(([date]) => date)
    .sort();
}

/** Ore per giorno dello slot: distribuzione proporzionale alla capacità dei giorni utili. */
export function distributeHours(days: readonly SlotDay[], hours: number): Map<string, number> {
  const usable = days.filter((day) => day.status === 'usable');
  const total = usable.reduce((sum, day) => sum + day.capacity, 0);
  const result = new Map<string, number>();
  if (total <= EPSILON) return result;
  for (const day of usable) result.set(day.date, (hours * day.capacity) / total);
  return result;
}

/** Capacità oraria dello slot (somma della capacità dei giorni utili). */
export function slotCapacity(slot: SlotParams, calendar: ResourceCalendar): number {
  return summarizeDays(computeSlotDays(slot, calendar)).capacityHours;
}

/**
 * Riscalatura delle ore quando date/override/carico di uno slot cambiano senza ore esplicite:
 * resta costante il rapporto ore/capacità (= ore per giorno utile in assenza di permessi),
 * quindi accorciando lo slot le ore in eccesso tornano non assegnate sul task.
 */
export function rescaleAllocatedHours(previousHours: number, previousCapacity: number, newCapacity: number): number {
  const scaled = previousCapacity > EPSILON ? (previousHours * newCapacity) / previousCapacity : previousHours;
  return round2(Math.min(scaled, newCapacity));
}

const listDates = (dates: string[], max = 10): string =>
  dates.length > max ? `${dates.slice(0, max).join(', ')} (+${dates.length - max})` : dates.join(', ');

export interface EvaluateSlotInput {
  slot: SlotParams;
  allocatedHours: number;
  calendar: ResourceCalendar;
  /** location_type del task: i blocchi trasferta valgono solo per i task presso il cliente. */
  locationType: 'sede' | 'cliente' | 'remoto';
  /** Altri slot della stessa risorsa (lo slot in modifica va escluso). */
  otherSlots: readonly ExistingSlot[];
}

/**
 * Errori bloccanti: NO_USABLE_DAYS, RESOURCE_UNAVAILABLE (tutti i giorni lavorabili coperti da assenze o
 * permessi), TRAVEL_BLOCKED (task presso il cliente in giorni di blocco trasferte), CAPACITY_EXCEEDED
 * (ore oltre la capacità dello slot, straordinario incluso), INVALID_OVERTIME (capacità normale + straordinario
 * oltre 24 ore al giorno).
 * Avvisi: ABSENCE_OVERLAP (giorni esclusi per assenza), RESOURCE_OVERLOAD (giorni in cui la somma delle ore degli
 * slot della risorsa supera la sua capacità, straordinario dichiarato incluso). La sovrapposizione di slot entro
 * la capacità non genera alcun avviso.
 */
export function evaluateSlot(input: EvaluateSlotInput): SlotEvaluation {
  const { slot, allocatedHours, calendar, locationType, otherSlots } = input;
  const days = computeSlotDays(slot, calendar);
  const { usableDays, capacityHours, normalCapacityHours, overtimeHours } = summarizeDays(days);
  const errors: SlotIssue[] = [];
  const warnings: SlotIssue[] = [];
  const result = (): SlotEvaluation => ({
    usable_days: usableDays,
    capacity_hours: capacityHours,
    normal_capacity_hours: normalCapacityHours,
    overtime_hours: overtimeHours,
    errors,
    warnings,
  });

  const overtime = slot.overtimeHoursPerDay ?? 0;
  if ((calendar.hoursPerDay * slot.loadPct) / 100 + overtime > MAX_DAY_HOURS + EPSILON) {
    errors.push({
      code: 'INVALID_OVERTIME',
      message: `Daily capacity plus overtime cannot exceed ${MAX_DAY_HOURS} hours per day`,
    });
  }

  const absenceDates = days.filter((day) => day.status === 'absence').map((day) => day.date);

  if (usableDays === 0) {
    const unavailable = days.some((day) => day.status === 'absence' || day.status === 'no_capacity');
    errors.push(
      unavailable
        ? {
            code: 'RESOURCE_UNAVAILABLE',
            message: 'The resource is unavailable (absences or permits) on every working day of the slot',
            dates: days.filter((d) => d.status === 'absence' || d.status === 'no_capacity').map((d) => d.date),
          }
        : { code: 'NO_USABLE_DAYS', message: 'The slot contains no working days for the resource' },
    );
    return result();
  }

  const usable = days.filter((day) => day.status === 'usable');
  const blocked = usable.filter((day) => day.travelBlocked).map((day) => day.date);
  if (locationType === 'cliente' && blocked.length > 0) {
    errors.push({
      code: 'TRAVEL_BLOCKED',
      message: `The resource is not available for travel on: ${listDates(blocked)}`,
      dates: blocked,
    });
  }

  if (allocatedHours > capacityHours + EPSILON) {
    errors.push({
      code: 'CAPACITY_EXCEEDED',
      message: `Allocated hours (${round2(allocatedHours)}) exceed the slot capacity (${capacityHours})`,
    });
  }

  if (absenceDates.length > 0) {
    warnings.push({
      code: 'ABSENCE_OVERLAP',
      message: `Days excluded because of approved absences: ${listDates(absenceDates)}`,
      dates: absenceDates,
    });
  }

  const ownLoad = new Map<string, DayLoadEntry[]>();
  addSlotLoad(ownLoad, days, allocatedHours);
  const totalLoad = new Map([...ownLoad].map(([date, entries]) => [date, [...entries]]));
  const contributors = new Map<string, number[]>();
  for (const other of otherSlots) {
    if (other.startDate > slot.endDate || other.endDate < slot.startDate) continue;
    const otherLoad = new Map<string, DayLoadEntry[]>();
    addSlotLoad(otherLoad, computeSlotDays(other, calendar), other.allocatedHours);
    for (const [date, entries] of otherLoad) {
      if (!ownLoad.has(date)) continue;
      totalLoad.set(date, [...(totalLoad.get(date) ?? []), ...entries]);
      contributors.set(date, [...(contributors.get(date) ?? []), other.id]);
    }
  }

  // Solo il superamento della capacità è un avviso: la semplice sovrapposizione di slot non lo è
  const overloaded = overloadedDates(calendar, totalLoad);
  if (overloaded.length > 0) {
    const slotIds = [...new Set(overloaded.flatMap((date) => contributors.get(date) ?? []))].sort((a, b) => a - b);
    warnings.push({
      code: 'RESOURCE_OVERLOAD',
      message: `The resource is overloaded on: ${listDates(overloaded)}`,
      dates: overloaded,
      ...(slotIds.length > 0 ? { slot_ids: slotIds } : {}),
    });
  }

  return result();
}
