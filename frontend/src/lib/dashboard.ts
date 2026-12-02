// Aggregazioni pure della dashboard (KPI): nessun accesso a rete o DOM, quindi testabili senza interfaccia.
import type { ISODate, Project, Task, TaskStatus } from '../api/types';
import { TASK_STATUSES } from '../api/types';
import { diffDays, addDays } from './dates';

export interface DashboardFilters {
  projectId: number | null;
  clientId: number | null;
}

export const NO_FILTERS: DashboardFilters = { projectId: null, clientId: null };

/** Stati "aperti" del task: gli stessi per cui il backend genera avvisi (completed/cancelled sono chiusi). */
export const OPEN_TASK_STATUSES: readonly TaskStatus[] = ['open', 'in_progress', 'paused'];
export const isOpenTask = (task: Pick<Task, 'status'>): boolean => OPEN_TASK_STATUSES.includes(task.status);

export function filterProjects(projects: readonly Project[], filters: DashboardFilters): Project[] {
  return projects.filter(
    (project) =>
      (filters.projectId === null || project.id === filters.projectId) &&
      (filters.clientId === null || project.client_id === filters.clientId),
  );
}

/** Task dei progetti che superano i filtri. */
export function filterTasks(tasks: readonly Task[], projects: readonly Project[], filters: DashboardFilters): Task[] {
  const ids = new Set(filterProjects(projects, filters).map((project) => project.id));
  return tasks.filter((task) => ids.has(task.project_id));
}

export function projectStatusCounts(projects: readonly Project[]): { open: number; closed: number } {
  const open = projects.filter((project) => project.status === 'open').length;
  return { open, closed: projects.length - open };
}

const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

/** Ore pianificate, consuntivate e residue: somma sui task, come i totali di progetto calcolati dal backend. */
export function hoursTotals(tasks: readonly Task[]): { planned: number; logged: number; remaining: number } {
  const sum = (pick: (task: Task) => number) => round2(tasks.reduce((total, task) => total + pick(task), 0));
  return { planned: sum((t) => t.planned_hours), logged: sum((t) => t.logged_hours), remaining: sum((t) => t.remaining_hours) };
}

export function tasksByStatus(tasks: readonly Task[]): Record<TaskStatus, number> {
  const counts = Object.fromEntries(TASK_STATUSES.map((status) => [status, 0])) as Record<TaskStatus, number>;
  for (const task of tasks) counts[task.status] += 1;
  return counts;
}

/** Task ancora aperti con consuntivo oltre il monte ore pianificato (eccedenza da evidenziare). */
export function overPlannedTasks(tasks: readonly Task[]): Task[] {
  return tasks.filter((task) => isOpenTask(task) && task.over_planned);
}

export type TaskSort = 'due' | 'name' | 'remaining' | 'excess';
export const TASK_SORTS: readonly TaskSort[] = ['due', 'name', 'remaining', 'excess'];

/** Ordinamento stabile dei task per le liste dei widget; senza scadenza vanno in fondo. */
export function sortTasks<T extends Task>(tasks: readonly T[], sort: TaskSort): T[] {
  const byId = (a: T, b: T) => a.id - b.id;
  const compare: Record<TaskSort, (a: T, b: T) => number> = {
    due: (a, b) => (a.due_date ?? '9999-12-31').localeCompare(b.due_date ?? '9999-12-31'),
    name: (a, b) => a.name.localeCompare(b.name),
    remaining: (a, b) => b.remaining_hours - a.remaining_hours,
    excess: (a, b) => b.excess_hours - a.excess_hours,
  };
  return [...tasks].sort((a, b) => compare[sort](a, b) || byId(a, b));
}

export interface UpcomingDeadline {
  task: Task;
  daysLeft: number;
  overdue: boolean;
}

/**
 * Scadenze imminenti: task aperti con scadenza entro `days` giorni da oggi (scaduti inclusi) e ore residue,
 * con la stessa regola di GET /utils/warnings. Ordinati per scadenza.
 */
export function upcomingDeadlines(tasks: readonly Task[], today: ISODate, days: number): UpcomingDeadline[] {
  const limit = addDays(today, days);
  return tasks
    .filter((task) => isOpenTask(task) && task.due_date !== null && task.due_date <= limit && task.remaining_hours > 0)
    .sort((a, b) => a.due_date!.localeCompare(b.due_date!) || a.id - b.id)
    .map((task) => ({ task, daysLeft: diffDays(today, task.due_date!), overdue: task.due_date! < today }));
}
