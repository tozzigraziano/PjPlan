// Calendario controlli: aggregazione di date già presenti nei dati (scadenze dei task, milestone, riunioni,
// assenze approvate, blocchi trasferte, festività) in una griglia mensile con filtri per tipo, progetto e risorsa.
import type { Absence, ISODate, Meeting, Milestone, Project, Resource, Slot, Task, TravelBlock } from '../api/types';
import { addDays, dayOfWeek, eachDay, endOfMonth, maxDate, minDate, startOfMonth, startOfWeek } from './dates';

export const CALENDAR_TYPES = ['task_due', 'milestone', 'meeting', 'absence', 'travel', 'holiday'] as const;
export type CalendarItemType = (typeof CALENDAR_TYPES)[number];

export interface CalendarItem {
  key: string;
  type: CalendarItemType;
  date: ISODate;
  title: string;
  /** Contesto secondario (progetto, tipo di assenza, ...). */
  detail: string | null;
  /** Pagina dell'entità collegata (null se non esiste una pagina, es. riunione senza progetto). */
  to: string | null;
  /** Progetto di riferimento; null = elemento globale (assenze, trasferte, festività). */
  projectId: number | null;
  /** Risorse coinvolte; null = elemento non legato a risorse (scadenze di progetto, milestone, festività). */
  resourceIds: number[] | null;
  /** Stato dell'elemento (task completato, milestone completata) per attenuarlo nella griglia. */
  done: boolean;
}

export interface CalendarSources {
  tasks: readonly Task[];
  projects: readonly Project[];
  slots: readonly Slot[];
  milestones: readonly Milestone[];
  meetings: readonly Meeting[];
  resources: readonly Resource[];
  absences: readonly Absence[];
  travelBlocks: readonly TravelBlock[];
  holidays: ReadonlyMap<ISODate, string>;
}

const TYPE_ORDER: Record<CalendarItemType, number> = { holiday: 0, absence: 1, travel: 2, meeting: 3, milestone: 4, task_due: 5 };
const fullName = (resource: Resource | undefined) => (resource ? `${resource.first_name} ${resource.last_name}` : '');

/** Giorni di una riunione (singola o ricorrente settimanale dal giorno di inizio, sul giorno della settimana indicato) nella finestra. */
export function meetingDates(meeting: Pick<Meeting, 'date' | 'recurrent' | 'day_of_week'>, from: ISODate, to: ISODate): ISODate[] {
  if (!meeting.recurrent) return meeting.date >= from && meeting.date <= to ? [meeting.date] : [];
  const weekday = meeting.day_of_week ?? dayOfWeek(meeting.date);
  return eachDay(maxDate(from, meeting.date), to).filter((date) => dayOfWeek(date) === weekday);
}

/** Elementi con data nella finestra [range.start, range.end] (estremi inclusi), uno per giorno coperto. */
export function buildCalendarItems(source: CalendarSources, range: { start: ISODate; end: ISODate }): CalendarItem[] {
  const items: CalendarItem[] = [];
  const projectName = new Map(source.projects.map((project) => [project.id, project.name]));
  const resourceById = new Map(source.resources.map((resource) => [resource.id, resource]));
  const resourcesOfTask = new Map<number, Set<number>>();
  for (const slot of source.slots) resourcesOfTask.set(slot.task_id, (resourcesOfTask.get(slot.task_id) ?? new Set<number>()).add(slot.resource_id));
  const inRange = (date: ISODate) => date >= range.start && date <= range.end;

  for (const task of source.tasks) {
    if (!task.due_date || task.status === 'cancelled' || !inRange(task.due_date)) continue;
    items.push({
      key: `task-${task.id}`,
      type: 'task_due',
      date: task.due_date,
      title: task.name,
      detail: projectName.get(task.project_id) ?? null,
      to: `/projects/${task.project_id}/tasks/${task.id}`,
      projectId: task.project_id,
      resourceIds: [...(resourcesOfTask.get(task.id) ?? [])],
      done: task.status === 'completed',
    });
  }
  for (const milestone of source.milestones) {
    if (!inRange(milestone.date)) continue;
    items.push({
      key: `milestone-${milestone.id}`,
      type: 'milestone',
      date: milestone.date,
      title: milestone.name,
      detail: projectName.get(milestone.project_id) ?? null,
      to: `/projects/${milestone.project_id}`,
      projectId: milestone.project_id,
      resourceIds: null,
      done: milestone.completed,
    });
  }
  for (const meeting of source.meetings) {
    for (const date of meetingDates(meeting, range.start, range.end)) {
      items.push({
        key: `meeting-${meeting.id}-${date}`,
        type: 'meeting',
        date,
        title: meeting.title,
        detail: [meeting.start_time, meeting.project_id !== null ? projectName.get(meeting.project_id) : null].filter(Boolean).join(' · ') || null,
        to: meeting.project_id !== null ? `/projects/${meeting.project_id}/meetings` : null,
        projectId: meeting.project_id,
        resourceIds: meeting.resource_ids,
        done: false,
      });
    }
  }
  for (const absence of source.absences) {
    if (!absence.approved) continue;
    for (const date of eachDay(maxDate(absence.start_date, range.start), minDate(absence.end_date, range.end))) {
      items.push({
        key: `absence-${absence.id}-${date}`,
        type: 'absence',
        date,
        title: fullName(resourceById.get(absence.resource_id)) || `#${absence.resource_id}`,
        detail: absence.type,
        to: `/resources/${absence.resource_id}`,
        projectId: null,
        resourceIds: [absence.resource_id],
        done: false,
      });
    }
  }
  for (const block of source.travelBlocks) {
    for (const date of eachDay(maxDate(block.start_date, range.start), minDate(block.end_date, range.end))) {
      items.push({
        key: `travel-${block.id}-${date}`,
        type: 'travel',
        date,
        title: fullName(resourceById.get(block.resource_id)) || `#${block.resource_id}`,
        detail: null,
        to: `/resources/${block.resource_id}`,
        projectId: null,
        resourceIds: [block.resource_id],
        done: false,
      });
    }
  }
  for (const [date, name] of source.holidays) {
    if (!inRange(date)) continue;
    items.push({ key: `holiday-${date}`, type: 'holiday', date, title: name, detail: null, to: '/holidays', projectId: null, resourceIds: null, done: false });
  }
  return items;
}

export interface CalendarFilters {
  types: ReadonlySet<CalendarItemType>;
  projectId: number | null;
  resourceId: number | null;
}

/**
 * Filtri: il tipo deve essere attivo; con un progetto selezionato restano gli elementi di quel progetto e quelli globali
 * (senza progetto); con una risorsa selezionata restano gli elementi che la coinvolgono e quelli non legati a risorse.
 */
export function filterCalendarItems(items: readonly CalendarItem[], filters: CalendarFilters): CalendarItem[] {
  return items.filter(
    (item) =>
      filters.types.has(item.type) &&
      (filters.projectId === null || item.projectId === null || item.projectId === filters.projectId) &&
      (filters.resourceId === null || item.resourceIds === null || item.resourceIds.includes(filters.resourceId)),
  );
}

/** Elementi per giorno, ordinati per tipo (festività → scadenze) e titolo. */
export function groupByDay(items: readonly CalendarItem[]): Map<ISODate, CalendarItem[]> {
  const byDay = new Map<ISODate, CalendarItem[]>();
  for (const item of items) byDay.set(item.date, [...(byDay.get(item.date) ?? []), item]);
  for (const list of byDay.values()) list.sort((a, b) => TYPE_ORDER[a.type] - TYPE_ORDER[b.type] || a.title.localeCompare(b.title) || a.key.localeCompare(b.key));
  return byDay;
}

export interface MonthGrid {
  month: ISODate;
  start: ISODate;
  end: ISODate;
  /** Settimane (lunedì-domenica) che coprono il mese. */
  weeks: ISODate[][];
}

export function monthGrid(anchor: ISODate): MonthGrid {
  const month = startOfMonth(anchor);
  const start = startOfWeek(month);
  const end = addDays(startOfWeek(endOfMonth(month)), 6);
  const days = eachDay(start, end);
  const weeks = Array.from({ length: days.length / 7 }, (_, i) => days.slice(i * 7, i * 7 + 7));
  return { month, start, end, weeks };
}
