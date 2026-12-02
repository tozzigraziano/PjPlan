// "Revisione attività" e "Annotazioni": elenchi filtrabili/ordinabili di task costruiti su campi esistenti.
import type { ISODate, Project, Slot, Task, TaskStatus } from '../api/types';
import { isOpenTask } from './dashboard';
import { deadlineStatus, type DeadlineStatus } from './progress';

export interface ReviewRow {
  task: Task;
  project: Project | undefined;
  /** Stato rispetto alla scadenza (stessa regola della scheda task, con la fine dell'ultimo slot assegnato). */
  deadline: DeadlineStatus;
  lastSlotEnd: ISODate | null;
}

export function buildReviewRows(tasks: readonly Task[], projects: readonly Project[], slots: readonly Slot[], today: ISODate): ReviewRow[] {
  const projectById = new Map(projects.map((project) => [project.id, project]));
  const lastEnd = new Map<number, ISODate>();
  for (const slot of slots) if (slot.end_date > (lastEnd.get(slot.task_id) ?? '')) lastEnd.set(slot.task_id, slot.end_date);
  return tasks.map((task) => ({
    task,
    project: projectById.get(task.project_id),
    deadline: deadlineStatus(task, today, lastEnd.get(task.id) ?? null),
    lastSlotEnd: lastEnd.get(task.id) ?? null,
  }));
}

export interface ReviewFilters {
  projectId: number | null;
  status: TaskStatus | null;
  ownerId: number | null;
  deadline: DeadlineStatus | null;
  overPlannedOnly: boolean;
  q: string;
}

export const NO_REVIEW_FILTERS: ReviewFilters = { projectId: null, status: null, ownerId: null, deadline: null, overPlannedOnly: false, q: '' };

export function filterReviewRows(rows: readonly ReviewRow[], filters: ReviewFilters): ReviewRow[] {
  const q = filters.q.trim().toLowerCase();
  return rows.filter(
    ({ task, deadline }) =>
      (filters.projectId === null || task.project_id === filters.projectId) &&
      (filters.status === null || task.status === filters.status) &&
      (filters.ownerId === null || task.task_owner_id === filters.ownerId) &&
      (filters.deadline === null || deadline === filters.deadline) &&
      (!filters.overPlannedOnly || task.over_planned) &&
      (q === '' || task.name.toLowerCase().includes(q)),
  );
}

export const REVIEW_SORT_KEYS = ['name', 'project', 'status', 'owner', 'due', 'planned', 'logged', 'remaining', 'completion', 'excess'] as const;
export type ReviewSortKey = (typeof REVIEW_SORT_KEYS)[number];
export type SortDirection = 'asc' | 'desc';
export interface ReviewSort {
  key: ReviewSortKey;
  direction: SortDirection;
}

/** Ordina le righe; le scadenze mancanti restano sempre in fondo, qualunque sia la direzione. */
export function sortReviewRows(rows: readonly ReviewRow[], sort: ReviewSort, ownerLabel: (id: number | null) => string): ReviewRow[] {
  const sign = sort.direction === 'asc' ? 1 : -1;
  const text = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: 'base' });
  const compare: Record<Exclude<ReviewSortKey, 'due'>, (a: ReviewRow, b: ReviewRow) => number> = {
    name: (a, b) => text(a.task.name, b.task.name),
    project: (a, b) => text(a.project?.name ?? '', b.project?.name ?? ''),
    status: (a, b) => text(a.task.status, b.task.status),
    owner: (a, b) => text(ownerLabel(a.task.task_owner_id), ownerLabel(b.task.task_owner_id)),
    planned: (a, b) => a.task.planned_hours - b.task.planned_hours,
    logged: (a, b) => a.task.logged_hours - b.task.logged_hours,
    remaining: (a, b) => a.task.remaining_hours - b.task.remaining_hours,
    completion: (a, b) => a.task.completion_pct - b.task.completion_pct,
    excess: (a, b) => a.task.excess_hours - b.task.excess_hours,
  };
  return [...rows].sort((a, b) => {
    if (sort.key === 'due') {
      const [da, db] = [a.task.due_date, b.task.due_date];
      if (da === null || db === null) return da === db ? a.task.id - b.task.id : da === null ? 1 : -1;
      return da.localeCompare(db) * sign || a.task.id - b.task.id;
    }
    return compare[sort.key](a, b) * sign || a.task.id - b.task.id;
  });
}

/** Clic sull'intestazione: stessa colonna inverte la direzione, colonna nuova parte da crescente. */
export function toggleSort(current: ReviewSort, key: ReviewSortKey): ReviewSort {
  return current.key === key ? { key, direction: current.direction === 'asc' ? 'desc' : 'asc' } : { key, direction: 'asc' };
}

export type AnnotationMode = 'with' | 'without' | 'all';

export interface AnnotationFilters {
  projectId: number | null;
  mode: AnnotationMode;
  q: string;
}

export const hasAnnotation = (task: Pick<Task, 'annotation'>): boolean => (task.annotation ?? '').trim().length > 0;

/**
 * Task per la vista Annotazioni: "with" = hanno un'annotazione; "without" = task ancora aperti senza annotazione
 * (quelli a cui potrebbe servirne una); "all" = tutti. La ricerca cerca nel nome e nel testo dell'annotazione.
 */
export function annotationTasks(tasks: readonly Task[], filters: AnnotationFilters): Task[] {
  const q = filters.q.trim().toLowerCase();
  return tasks
    .filter((task) => filters.projectId === null || task.project_id === filters.projectId)
    .filter((task) => (filters.mode === 'with' ? hasAnnotation(task) : filters.mode === 'without' ? isOpenTask(task) && !hasAnnotation(task) : true))
    .filter((task) => q === '' || task.name.toLowerCase().includes(q) || (task.annotation ?? '').toLowerCase().includes(q))
    .sort((a, b) => a.project_id - b.project_id || a.name.localeCompare(b.name) || a.id - b.id);
}
