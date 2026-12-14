import { useMemo } from 'react';
import type { Resource, Slot, Task } from '../../api/types';
import { rangesOverlap } from '../../lib/dates';
import { analyzeResourceLoad, buildCalendar, packRows, summarizeResource, type TimelineRange } from '../../lib/planner';
import { calendarRange, useCalendarData } from '../planning/usePlanningData';
import type { Lane } from '../planning/PlannerGrid';

interface LaneInput {
  resources: readonly Resource[];
  slots: readonly Slot[];
  tasks: readonly Task[];
  range: TimelineRange;
  projectId: number | null;
  resourceId: number | null;
  showHidden: boolean;
}

/**
 * Corsie di sola lettura per la Gantt per risorsa: stessi helper del planner (calendario con festività, assenze e
 * permessi; analisi del carico; impilamento degli slot), con il calendario caricato per le sole risorse visibili.
 */
export function useResourceLanes({ resources, slots, tasks, range, projectId, resourceId, showHidden }: LaneInput) {
  const visible = useMemo(
    () => resources.filter((resource) => (showHidden || !resource.hidden) && (resourceId === null || resource.id === resourceId)),
    [resources, showHidden, resourceId],
  );
  const window = useMemo(() => calendarRange(range, slots), [range, slots]);
  const ids = useMemo(() => visible.map((resource) => resource.id), [visible]);
  const calendarData = useCalendarData(ids, window.from, window.to);

  const lanes = useMemo<Lane[]>(() => {
    const projectOf = new Map(tasks.map((task) => [task.id, task.project_id]));
    const holidays = new Set(calendarData.holidays.keys());
    return visible.map((resource) => {
      const availability = calendarData.availability.get(resource.id);
      const calendar = buildCalendar(resource, holidays, availability?.absences, availability?.permits);
      const own = slots.filter((slot) => slot.resource_id === resource.id);
      const analysis = analyzeResourceLoad(own, calendar);
      const shown = own.filter(
        (slot) => rangesOverlap(slot.start_date, slot.end_date, range.start, range.end) && (projectId === null || projectOf.get(slot.task_id) === projectId),
      );
      const rows = packRows(shown);
      const rowCount = Math.max(1, ...[...rows.values()].map((row) => row + 1));
      return { resource, slots: shown, rows, rowCount, calendar, analysis, summary: summarizeResource(analysis.load, calendar, range, analysis.overtime), availability };
    });
  }, [visible, slots, tasks, range, projectId, calendarData]);

  return { lanes, holidays: calendarData.holidays };
}
