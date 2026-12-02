import { useMemo } from 'react';
import type { Resource, Slot } from '../../api/types';
import { buildCalendar, type GroupKind, type TimelineRange } from '../../lib/planner';
import { computeResourceLoad } from '../../lib/resourceLoad';
import { calendarRange, useCalendarData } from '../planning/usePlanningData';

/**
 * Righe di carico (ore assegnate vs disponibili) per le risorse indicate nella finestra, con festività, assenze e
 * permessi caricati come nel planner (`useCalendarData`, concorrenza limitata). Usato dalla vista Carico risorse e
 * dal widget della dashboard. `loaded` diventa true quando la disponibilità è stata caricata: prima i totali
 * sarebbero provvisori (senza assenze e festività).
 */
export function useResourceLoadRows(resources: readonly Resource[], slots: readonly Slot[], range: TimelineRange, kind: GroupKind) {
  const window = useMemo(() => calendarRange(range, slots), [range, slots]);
  const ids = useMemo(() => resources.map((resource) => resource.id), [resources]);
  const calendarData = useCalendarData(ids, window.from, window.to);

  const rows = useMemo(() => {
    const holidays = new Set(calendarData.holidays.keys());
    const calendars = new Map(
      resources.map((resource) => {
        const availability = calendarData.availability.get(resource.id);
        return [resource.id, buildCalendar(resource, holidays, availability?.absences, availability?.permits)] as const;
      }),
    );
    return computeResourceLoad(resources, slots, calendars, range, kind, (resource) => buildCalendar(resource, holidays));
  }, [resources, slots, range, kind, calendarData]);

  return { rows, loaded: calendarData.loaded };
}
