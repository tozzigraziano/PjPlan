// Matematica della vista Gantt di progetto: intervallo di un task (anche senza date), finestra della griglia,
// righe raggruppate per revisione e posizione sulle colonne CSS Grid (1 colonna = 1 giorno).
import type { ISODate, Milestone, Revision, Slot, Task } from '../api/types';
import { addDays, diffDays, maxDate, minDate, startOfWeek } from './dates';
import { placeRange, type PlannerView, type TimelineRange } from './planner';

export type GanttZoom = PlannerView;
export const GANTT_ZOOMS: GanttZoom[] = ['day', 'week', 'month'];
/** Larghezza minima del giorno (px) per zoom: le colonne si allargano per riempire lo spazio disponibile. */
export const GANTT_DAY_WIDTH: Record<GanttZoom, number> = { day: 30, week: 12, month: 4 };

/**
 * Da dove proviene l'intervallo mostrato per un task:
 * - dates: da start_date e due_date;
 * - slots: senza date proprie, dal primo all'ultimo slot assegnato;
 * - start_only / due_only: una sola data nota (marcatore di un giorno);
 * - undated: nessuna data né slot (nessuna barra, il task è elencato senza barra).
 */
export type SpanKind = 'dates' | 'slots' | 'start_only' | 'due_only' | 'undated';

export interface TaskSpan {
  kind: SpanKind;
  start: ISODate | null;
  end: ISODate | null;
  /** Intervallo coperto dagli slot assegnati (fine prevista dalla pianificazione), se presenti. */
  slotStart: ISODate | null;
  slotEnd: ISODate | null;
}

/** Intervallo del task: priorità alle date del task, poi agli slot; le date incoerenti (fine < inizio) sono invertite. */
export function taskSpan(task: Pick<Task, 'start_date' | 'due_date'>, slots: readonly Pick<Slot, 'start_date' | 'end_date'>[]): TaskSpan {
  const slotStart = slots.reduce<ISODate | null>((min, s) => (min === null || s.start_date < min ? s.start_date : min), null);
  const slotEnd = slots.reduce<ISODate | null>((max, s) => (max === null || s.end_date > max ? s.end_date : max), null);
  const { start_date: start, due_date: due } = task;
  const base = { slotStart, slotEnd };
  if (start && due) return { ...base, kind: 'dates', start: minDate(start, due), end: maxDate(start, due) };
  if (slotStart && slotEnd) {
    // Con una sola data nota, l'intervallo degli slot si estende fino a includerla
    const from = start ? minDate(start, slotStart) : slotStart;
    const to = due ? maxDate(due, slotEnd) : slotEnd;
    return { ...base, kind: 'slots', start: from, end: to };
  }
  if (start) return { ...base, kind: 'start_only', start, end: start };
  if (due) return { ...base, kind: 'due_only', start: due, end: due };
  return { ...base, kind: 'undated', start: null, end: null };
}

/**
 * Finestra della griglia: dalla prima all'ultima data presente (compresa oggi), allargata di `padDays` e allineata
 * a settimane intere. Oltre MAX_DAYS giorni si restringe attorno a oggi per non generare griglie enormi.
 */
export const GANTT_MAX_DAYS = 1100;

export function ganttRange(dates: readonly (ISODate | null)[], today: ISODate, padDays = 7): TimelineRange {
  const known = dates.filter((date): date is ISODate => date !== null);
  let start = known.reduce(minDate, today);
  let end = known.reduce(maxDate, today);
  if (diffDays(start, end) + 1 > GANTT_MAX_DAYS) {
    start = maxDate(start, addDays(today, -Math.floor(GANTT_MAX_DAYS / 3)));
    end = minDate(end, addDays(today, Math.floor((GANTT_MAX_DAYS * 2) / 3)));
  }
  const from = startOfWeek(addDays(start, -padDays));
  const to = addDays(startOfWeek(addDays(end, padDays)), 6);
  return { start: from, end: to, days: diffDays(from, to) + 1 };
}

export interface BarLayout {
  column: number;
  span: number;
  clippedStart: boolean;
  clippedEnd: boolean;
}

/** Posizione sulle colonne della griglia; null per task senza date o fuori finestra. */
export function barLayout(span: Pick<TaskSpan, 'start' | 'end'>, range: TimelineRange): BarLayout | null {
  if (!span.start || !span.end) return null;
  return placeRange(span.start, span.end, range);
}

/** Colonna (1-based) di una data nella finestra, o null se fuori (usata da oggi e dalle milestone). */
export function columnOf(date: ISODate, range: TimelineRange): number | null {
  if (date < range.start || date > range.end) return null;
  return diffDays(range.start, date) + 1;
}

/**
 * Data da portare in vista all'apertura: oggi se cade nell'intervallo dei contenuti, altrimenti l'inizio dei contenuti
 * (la finestra comprende sempre oggi e, se i task sono lontani, il Gantt si aprirebbe su un'area vuota).
 */
export function ganttFocusDate(dates: readonly (ISODate | null)[], today: ISODate): ISODate {
  const known = dates.filter((date): date is ISODate => date !== null);
  if (known.length === 0) return today;
  const first = known.reduce(minDate);
  const last = known.reduce(maxDate);
  return today >= first && today <= last ? today : first;
}

export type GanttRow =
  | { type: 'group'; key: string; revision: Revision | null; taskCount: number; span: TaskSpan }
  | { type: 'task'; key: string; task: Task; span: TaskSpan };

/**
 * Righe del Gantt: le revisioni in ordine di codice (con il loro intervallo complessivo), ciascuna seguita dai propri
 * task; in fondo i task senza revisione. Le revisioni senza task non producono righe.
 */
export function buildGanttRows(revisions: readonly Revision[], tasks: readonly Task[], slotsByTask: ReadonlyMap<number, readonly Slot[]>): GanttRow[] {
  const spanOf = (task: Task) => taskSpan(task, slotsByTask.get(task.id) ?? []);
  const order = (a: Task, b: Task) => a.sort_order - b.sort_order || a.id - b.id;
  const rows: GanttRow[] = [];
  const addGroup = (revision: Revision | null, groupTasks: Task[]) => {
    if (groupTasks.length === 0) return;
    const spans = groupTasks.map(spanOf);
    const starts = spans.map((s) => s.start).filter((d): d is ISODate => d !== null);
    const ends = spans.map((s) => s.end).filter((d): d is ISODate => d !== null);
    const start = starts.length ? starts.reduce(minDate) : null;
    const end = ends.length ? ends.reduce(maxDate) : null;
    const groupSpan: TaskSpan = { kind: start ? 'dates' : 'undated', start, end, slotStart: null, slotEnd: null };
    rows.push({ type: 'group', key: `rev-${revision?.id ?? 'none'}`, revision, taskCount: groupTasks.length, span: groupSpan });
    groupTasks.forEach((task, index) => rows.push({ type: 'task', key: `task-${task.id}`, task, span: spans[index] }));
  };
  for (const revision of [...revisions].sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }) || a.id - b.id)) {
    addGroup(revision, tasks.filter((task) => task.revision_id === revision.id).sort(order));
  }
  const known = new Set(revisions.map((revision) => revision.id));
  addGroup(
    null,
    tasks.filter((task) => task.revision_id === null || !known.has(task.revision_id)).sort(order),
  );
  return rows;
}

/** Milestone nella finestra, ordinate per data. */
export function visibleMilestones(milestones: readonly Milestone[], range: TimelineRange): Milestone[] {
  return milestones.filter((milestone) => milestone.date >= range.start && milestone.date <= range.end).sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
}

export interface BarFill {
  /** Quota assegnata e consuntivata rispetto al monte ore pianificato, limitate al 100% (0-100). */
  allocatedPct: number;
  loggedPct: number;
  excess: boolean;
}

/** Riempimenti della barra del task nel Gantt, derivati dalle stesse grandezze delle tre barre visive. */
export function barFill(task: Pick<Task, 'planned_hours' | 'allocated_hours' | 'logged_hours' | 'over_planned'>): BarFill {
  const share = (value: number) => (task.planned_hours > 0 ? Math.min(100, Math.round((value / task.planned_hours) * 100)) : 0);
  return { allocatedPct: share(task.allocated_hours), loggedPct: share(task.logged_hours), excess: task.over_planned };
}
