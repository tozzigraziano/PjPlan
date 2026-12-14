// Logica pura della pianificazione a slot: finestra temporale, posizionamento sulla griglia, spostamento,
// ridimensionamento, impilamento e rilevamento conflitti/sovraccarichi lato client.
// Il backend resta l'autorità: questi calcoli servono a visualizzare e a prevedere, i salvataggi passano dall'API.
import type { ISODate, Resource, Slot, Task } from '../api/types';
import {
  addDays,
  addMonths,
  dayOfWeek,
  daysInclusive,
  diffDays,
  eachDay,
  endOfMonth,
  maxDate,
  minDate,
  startOfMonth,
  startOfWeek,
} from './dates';

export type PlannerView = 'day' | 'week' | 'month';
export const PLANNER_VIEWS: PlannerView[] = ['day', 'week', 'month'];

export interface TimelineRange {
  start: ISODate;
  end: ISODate;
  days: number;
}

/**
 * Finestra visibile per vista:
 * - giornaliera: 14 giorni dal lunedì della settimana della data di riferimento (1 colonna = 1 giorno);
 * - settimanale: 12 settimane dal lunedì (colonne raggruppate per settimana);
 * - mensile: 6 mesi dal primo del mese (colonne raggruppate per mese).
 * La griglia è sempre a giorni: cambia la larghezza del giorno, quindi gli slot restano posizionati con precisione.
 */
export function timelineRange(view: PlannerView, anchor: ISODate): TimelineRange {
  let start: ISODate;
  let end: ISODate;
  if (view === 'day') {
    start = startOfWeek(anchor);
    end = addDays(start, 13);
  } else if (view === 'week') {
    start = startOfWeek(anchor);
    end = addDays(start, 12 * 7 - 1);
  } else {
    start = startOfMonth(anchor);
    end = endOfMonth(addMonths(start, 5));
  }
  return { start, end, days: daysInclusive(start, end) };
}

/** Data di riferimento della finestra precedente/successiva. */
export function shiftAnchor(view: PlannerView, anchor: ISODate, direction: -1 | 1): ISODate {
  if (view === 'day') return addDays(startOfWeek(anchor), direction * 7);
  if (view === 'week') return addDays(startOfWeek(anchor), direction * 28);
  return addMonths(startOfMonth(anchor), direction * 3);
}

export const DAY_WIDTH: Record<PlannerView, number> = { day: 64, week: 16, month: 6 };

export interface HeaderGroup {
  key: string;
  start: ISODate;
  /** Indice (0-based) del primo giorno e numero di giorni coperti nella finestra. */
  index: number;
  span: number;
  kind: GroupKind;
}

export type GroupKind = 'day' | 'week' | 'month';

/** Raggruppamento dei giorni della finestra per giorno, settimana (lun-dom) o mese. */
export function groupDays(range: TimelineRange, kind: GroupKind): HeaderGroup[] {
  const groups: HeaderGroup[] = [];
  let index = 0;
  let cursor = range.start;
  while (cursor <= range.end) {
    const groupEnd = kind === 'day' ? cursor : kind === 'week' ? addDays(startOfWeek(cursor), 6) : endOfMonth(cursor);
    const end = minDate(groupEnd, range.end);
    const span = daysInclusive(cursor, end);
    groups.push({ key: `${kind}-${cursor}`, start: cursor, index, span, kind });
    index += span;
    cursor = addDays(end, 1);
  }
  return groups;
}

/** Righe di intestazione per vista: giornaliera = settimane + giorni, settimanale = mesi + settimane, mensile = mesi. */
export function headerRows(view: PlannerView): GroupKind[] {
  if (view === 'day') return ['week', 'day'];
  if (view === 'week') return ['month', 'week'];
  return ['month'];
}

export interface Placement {
  /** Colonna CSS Grid (1-based) e numero di colonne occupate. */
  column: number;
  span: number;
  clippedStart: boolean;
  clippedEnd: boolean;
}

/** Posizione di un intervallo nella finestra; null se non visibile. */
export function placeRange(startDate: ISODate, endDate: ISODate, range: TimelineRange): Placement | null {
  if (endDate < range.start || startDate > range.end) return null;
  const start = maxDate(startDate, range.start);
  const end = minDate(endDate, range.end);
  return {
    column: diffDays(range.start, start) + 1,
    span: daysInclusive(start, end),
    clippedStart: startDate < range.start,
    clippedEnd: endDate > range.end,
  };
}

/** Data corrispondente a un indice di giorno nella finestra (limitato alla finestra). */
export function dateAtIndex(range: TimelineRange, index: number): ISODate {
  return addDays(range.start, Math.min(Math.max(0, index), range.days - 1));
}

/** Data sotto il puntatore, dalla coordinata x relativa all'inizio della corsia. */
export function dateAtOffset(range: TimelineRange, offsetX: number, dayWidth: number): ISODate {
  return dateAtIndex(range, Math.floor(offsetX / dayWidth));
}

/** Aggancio della data di rilascio di un nuovo task: giorno, lunedì della settimana o primo del mese. */
export function snapDate(view: PlannerView, date: ISODate): ISODate {
  if (view === 'week') return startOfWeek(date);
  if (view === 'month') return startOfMonth(date);
  return date;
}

/** Spostamento di uno slot: la durata in giorni di calendario resta invariata. */
export function moveRange(
  slot: Pick<Slot, 'start_date' | 'end_date'>,
  newStart: ISODate,
): { start_date: ISODate; end_date: ISODate } {
  const length = diffDays(slot.start_date, slot.end_date);
  return { start_date: newStart, end_date: addDays(newStart, length) };
}

/** Ridimensionamento da un bordo: il bordo opposto resta fisso e l'intervallo non si inverte mai. */
export function resizeRange(
  slot: Pick<Slot, 'start_date' | 'end_date'>,
  edge: 'start' | 'end',
  date: ISODate,
): { start_date: ISODate; end_date: ISODate } {
  if (edge === 'start') return { start_date: minDate(date, slot.end_date), end_date: slot.end_date };
  return { start_date: slot.start_date, end_date: maxDate(date, slot.start_date) };
}

/** Impilamento greedy degli slot di una corsia: righe senza sovrapposizioni di date. */
export function packRows<T extends Pick<Slot, 'id' | 'start_date' | 'end_date'>>(slots: readonly T[]): Map<number, number> {
  const sorted = [...slots].sort((a, b) => a.start_date.localeCompare(b.start_date) || a.id - b.id);
  const rowEnds: ISODate[] = [];
  const rows = new Map<number, number>();
  for (const slot of sorted) {
    let row = rowEnds.findIndex((end) => end < slot.start_date);
    if (row === -1) {
      row = rowEnds.length;
      rowEnds.push(slot.end_date);
    } else {
      rowEnds[row] = slot.end_date;
    }
    rows.set(slot.id, row);
  }
  return rows;
}

// --- Calendario della risorsa (stessa semantica di backend/src/lib/capacity.ts) ---

export interface ResourceCalendar {
  hoursPerDay: number;
  workingDays: readonly number[];
  holidays: ReadonlySet<ISODate>;
  absences: readonly { start_date: ISODate; end_date: ISODate }[];
  /** Ore di permesso approvate per data. */
  permitHours: ReadonlyMap<ISODate, number>;
}

export function buildCalendar(
  resource: Pick<Resource, 'hours_per_day' | 'working_days'>,
  holidays: ReadonlySet<ISODate>,
  absences: readonly { start_date: ISODate; end_date: ISODate; approved?: boolean }[] = [],
  permits: readonly { date: ISODate; start_time: string; end_time: string; approved?: boolean }[] = [],
): ResourceCalendar {
  const permitHours = new Map<ISODate, number>();
  for (const permit of permits) {
    if (permit.approved === false) continue;
    const [sh, sm] = permit.start_time.split(':').map(Number);
    const [eh, em] = permit.end_time.split(':').map(Number);
    const hours = Math.max(0, (eh * 60 + em - (sh * 60 + sm)) / 60);
    permitHours.set(permit.date, (permitHours.get(permit.date) ?? 0) + hours);
  }
  return {
    hoursPerDay: resource.hours_per_day,
    workingDays: resource.working_days,
    holidays,
    absences: absences.filter((absence) => absence.approved !== false),
    permitHours,
  };
}

export type SlotFlags = Pick<Slot, 'allow_saturday' | 'allow_sunday' | 'allow_holidays' | 'load_pct'> & {
  /** Straordinario dichiarato per giorno utile (default 0). */
  overtime_hours_per_day?: number;
};

const NO_OVERRIDES: SlotFlags = { allow_saturday: false, allow_sunday: false, allow_holidays: false, load_pct: 100 };

/** Capacità normale della risorsa in un giorno per lo slot (0 se non lavorativo, festivo, assente), senza straordinario. */
export function normalDayCapacity(calendar: ResourceCalendar, date: ISODate, flags: SlotFlags = NO_OVERRIDES): number {
  const dow = dayOfWeek(date);
  const working =
    calendar.workingDays.includes(dow) || (dow === 6 && flags.allow_saturday) || (dow === 0 && flags.allow_sunday);
  if (!working) return 0;
  if (!flags.allow_holidays && calendar.holidays.has(date)) return 0;
  if (calendar.absences.some((a) => a.start_date <= date && date <= a.end_date)) return 0;
  const base = Math.max(0, calendar.hoursPerDay - (calendar.permitHours.get(date) ?? 0));
  return (base * flags.load_pct) / 100;
}

/**
 * Ore disponibili in un giorno per lo slot: capacità normale + straordinario dichiarato (solo nei giorni utili,
 * cioè con capacità normale > 0), come il backend.
 */
export function dayCapacity(calendar: ResourceCalendar, date: ISODate, flags: SlotFlags = NO_OVERRIDES): number {
  const normal = normalDayCapacity(calendar, date, flags);
  return normal > 0 ? normal + Math.max(0, flags.overtime_hours_per_day ?? 0) : 0;
}

/** Capacità della risorsa in un giorno con carico: ore al giorno meno i permessi (come il backend, indipendente dai flag dello slot). */
export function resourceDayCapacity(calendar: ResourceCalendar, date: ISODate): number {
  return Math.max(0, calendar.hoursPerDay - (calendar.permitHours.get(date) ?? 0));
}

/** Ore disponibili di un giorno: con carico quelle della risorsa (gli slot possono rendere utile un giorno non lavorativo), altrimenti del calendario. */
export function availableOn(calendar: ResourceCalendar, date: ISODate, hasLoad: boolean): number {
  return hasLoad ? resourceDayCapacity(calendar, date) : dayCapacity(calendar, date);
}

/** Ore dello slot per giorno, distribuite in proporzione alla capacità dei giorni utili (come il backend). */
export function distributeSlot(
  slot: Pick<Slot, 'start_date' | 'end_date' | 'allocated_hours'> & SlotFlags,
  calendar: ResourceCalendar,
): Map<ISODate, number> {
  const capacities = eachDay(slot.start_date, slot.end_date).map((date) => [date, dayCapacity(calendar, date, slot)] as const);
  const total = capacities.reduce((sum, [, capacity]) => sum + capacity, 0);
  const result = new Map<ISODate, number>();
  if (total <= 0) return result;
  for (const [date, capacity] of capacities) {
    if (capacity > 0) result.set(date, (slot.allocated_hours * capacity) / total);
  }
  return result;
}

/** Data di fine che copre (almeno) le ore indicate partendo da start; limitata a maxDays giorni. */
export function endDateForHours(
  start: ISODate,
  hours: number,
  calendar: ResourceCalendar,
  flags: SlotFlags = NO_OVERRIDES,
  maxDays = 366,
): ISODate {
  let covered = 0;
  let date = start;
  for (let i = 0; i < maxDays; i++) {
    date = addDays(start, i);
    covered += dayCapacity(calendar, date, flags);
    if (covered >= hours - 1e-6) return date;
  }
  return date;
}

export interface ResourceLoad {
  /** Ore assegnate per giorno (somma degli slot). */
  load: Map<ISODate, number>;
  /** Straordinario dichiarato per giorno (somma degli slot attivi quel giorno). */
  overtime: Map<ISODate, number>;
  /** Giorni in cui la somma delle ore supera la capacità (normale + straordinario dichiarato). */
  overloadedDays: Set<ISODate>;
  /** Slot attivi in almeno un giorno sovraccarico: la semplice sovrapposizione entro la capacità non conta. */
  conflictingSlots: Set<number>;
}

const EPSILON = 1e-6;

/** Carico per giorno, straordinario e sovraccarichi (regola del backend) degli slot di una risorsa. */
export function analyzeResourceLoad(
  slots: readonly (Pick<Slot, 'id' | 'start_date' | 'end_date' | 'allocated_hours'> & SlotFlags)[],
  calendar: ResourceCalendar,
): ResourceLoad {
  const load = new Map<ISODate, number>();
  const overtime = new Map<ISODate, number>();
  const slotsByDay = new Map<ISODate, number[]>();
  for (const slot of slots) {
    for (const [date, hours] of distributeSlot(slot, calendar)) {
      if (hours <= EPSILON) continue;
      load.set(date, (load.get(date) ?? 0) + hours);
      overtime.set(date, (overtime.get(date) ?? 0) + Math.max(0, slot.overtime_hours_per_day ?? 0));
      slotsByDay.set(date, [...(slotsByDay.get(date) ?? []), slot.id]);
    }
  }
  const overloadedDays = new Set<ISODate>();
  const conflictingSlots = new Set<number>();
  for (const [date, hours] of load) {
    if (hours > resourceDayCapacity(calendar, date) + (overtime.get(date) ?? 0) + EPSILON) {
      overloadedDays.add(date);
      slotsByDay.get(date)?.forEach((id) => conflictingSlots.add(id));
    }
  }
  return { load, overtime, overloadedDays, conflictingSlots };
}

export interface ResourceSummary {
  allocated: number;
  /** Ore disponibili normali della finestra. */
  available: number;
  /** Straordinario dichiarato dagli slot nella finestra (capacità extra oltre `available`). */
  overtime: number;
}

/** Ore assegnate, disponibili e di straordinario dichiarato della risorsa nella finestra visibile. */
export function summarizeResource(
  load: ReadonlyMap<ISODate, number>,
  calendar: ResourceCalendar,
  range: TimelineRange,
  overtime: ReadonlyMap<ISODate, number> = new Map(),
): ResourceSummary {
  let allocated = 0;
  let available = 0;
  let extra = 0;
  for (const date of eachDay(range.start, range.end)) {
    allocated += load.get(date) ?? 0;
    available += availableOn(calendar, date, (load.get(date) ?? 0) > EPSILON);
    extra += overtime.get(date) ?? 0;
  }
  const round = (value: number) => Math.round(value * 100) / 100;
  return { allocated: round(allocated), available: round(available), overtime: round(extra) };
}

/** Task che possono ricevere nuove assegnazioni: non completati/annullati, con ore non ancora assegnate. */
export function isAssignable(task: Pick<Task, 'status' | 'unallocated_hours'>): boolean {
  return task.status !== 'completed' && task.status !== 'cancelled' && task.unallocated_hours > 0;
}
