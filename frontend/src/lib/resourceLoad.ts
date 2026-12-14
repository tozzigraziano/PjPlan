// Carico delle risorse per periodo (vista "Carico risorse" e widget della dashboard): ore assegnate vs disponibili.
// Riusa i calcoli del planner (calendario della risorsa, distribuzione degli slot sui giorni utili): nessuna
// duplicazione della logica di capacità, che resta quella del backend.
import type { ISODate, Resource, Slot } from '../api/types';
import {
  analyzeResourceLoad,
  availableOn,
  groupDays,
  type GroupKind,
  type ResourceCalendar,
  type TimelineRange,
} from './planner';
import { addDays, eachDay } from './dates';

export type LoadLevel = 'idle' | 'low' | 'mid' | 'high' | 'over';

const EPSILON = 1e-6;
const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

/** Percentuale di utilizzo (assegnato / disponibile); con 0 ore disponibili e ore assegnate è oltre il 100%. */
export function utilization(allocated: number, available: number): number {
  if (available > EPSILON) return (allocated / available) * 100;
  return allocated > EPSILON ? Infinity : 0;
}

/** Fasce di carico per la mappa di calore: libero, basso (<50%), medio (<85%), alto (fino al 100%), sovraccarico. */
export function loadLevel(allocated: number, available: number): LoadLevel {
  if (allocated <= EPSILON) return 'idle';
  const pct = utilization(allocated, available);
  if (pct > 100 + EPSILON) return 'over';
  if (pct >= 85) return 'high';
  if (pct >= 50) return 'mid';
  return 'low';
}

export interface LoadCell {
  start: ISODate;
  end: ISODate;
  allocated: number;
  /** Ore disponibili: capacità normale + straordinario dichiarato dagli slot attivi. */
  available: number;
  /** Parte di `available` dovuta a straordinario dichiarato. */
  overtime: number;
  level: LoadLevel;
}

export interface ResourceLoadRow {
  resource: Resource;
  cells: LoadCell[];
  allocated: number;
  available: number;
  overtime: number;
  level: LoadLevel;
  /** Giorni della finestra in cui il carico   supera la capacità del giorno (straordinario incluso). */
  overloadedDays: number;
}

/** Una riga per risorsa con una cella per giorno/settimana/mese della finestra. */
export function computeResourceLoad(
  resources: readonly Resource[],
  slots: readonly Slot[],
  calendars: ReadonlyMap<number, ResourceCalendar>,
  range: TimelineRange,
  kind: GroupKind,
  fallbackCalendar: (resource: Resource) => ResourceCalendar,
): ResourceLoadRow[] {
  const groups = groupDays(range, kind);
  return resources.map((resource) => {
    const calendar = calendars.get(resource.id) ?? fallbackCalendar(resource);
    const analysis = analyzeResourceLoad(
      slots.filter((slot) => slot.resource_id === resource.id),
      calendar,
    );
    let allocated = 0;
    let available = 0;
    let overtime = 0;
    const cells = groups.map((group) => {
      const end = addDays(group.start, group.span - 1);
      let cellAllocated = 0;
      let cellAvailable = 0;
      let cellOvertime = 0;
      for (const date of eachDay(group.start, end)) {
        const dayLoad = analysis.load.get(date) ?? 0;
        const extra = analysis.overtime.get(date) ?? 0;
        cellAllocated += dayLoad;
        cellOvertime += extra;
        cellAvailable += availableOn(calendar, date, dayLoad > EPSILON) + extra;
      }
      allocated += cellAllocated;
      available += cellAvailable;
      overtime += cellOvertime;
      return {
        start: group.start,
        end,
        allocated: round2(cellAllocated),
        available: round2(cellAvailable),
        overtime: round2(cellOvertime),
        level: loadLevel(cellAllocated, cellAvailable),
      };
    });
    const overloadedDays = [...analysis.overloadedDays].filter((date) => date >= range.start && date <= range.end).length;
    return {
      resource,
      cells,
      allocated: round2(allocated),
      available: round2(available),
      overtime: round2(overtime),
      level: loadLevel(allocated, available),
      overloadedDays,
    };
  });
}
