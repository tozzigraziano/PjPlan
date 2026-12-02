// Logica pura della bacheca Kanban: raggruppamento per stato, filtri e cambio di stato con rollback.
import type { Project, Slot, Task, TaskStatus } from '../api/types';
import { TASK_STATUSES } from '../api/types';

export const KANBAN_COLUMNS: readonly TaskStatus[] = TASK_STATUSES;

export interface KanbanFilters {
  projectId: number | null;
  ownerId: number | null;
  resourceId: number | null;
}

export const NO_KANBAN_FILTERS: KanbanFilters = { projectId: null, ownerId: null, resourceId: null };

/** Filtra per progetto, responsabile del task e risorsa (almeno uno slot del task assegnato alla risorsa). */
export function filterKanbanTasks(tasks: readonly Task[], slots: readonly Slot[], filters: KanbanFilters): Task[] {
  const taskIdsOfResource =
    filters.resourceId === null ? null : new Set(slots.filter((slot) => slot.resource_id === filters.resourceId).map((slot) => slot.task_id));
  return tasks.filter(
    (task) =>
      (filters.projectId === null || task.project_id === filters.projectId) &&
      (filters.ownerId === null || task.task_owner_id === filters.ownerId) &&
      (taskIdsOfResource === null || taskIdsOfResource.has(task.id)),
  );
}

/** Colonne per stato; dentro la colonna: scadenza più vicina (senza scadenza in fondo), poi ordine del progetto. */
export function groupByStatus(tasks: readonly Task[]): Record<TaskStatus, Task[]> {
  const columns = Object.fromEntries(KANBAN_COLUMNS.map((status) => [status, [] as Task[]])) as Record<TaskStatus, Task[]>;
  for (const task of tasks) columns[task.status].push(task);
  for (const status of KANBAN_COLUMNS) {
    columns[status].sort(
      (a, b) => (a.due_date ?? '9999-12-31').localeCompare(b.due_date ?? '9999-12-31') || a.sort_order - b.sort_order || a.id - b.id,
    );
  }
  return columns;
}

/** Il cambio di stato è possibile con il permesso di modifica dei task e su progetti aperti (il backend risponde comunque 409). */
export function canChangeStatus(project: Pick<Project, 'status'> | undefined, canUpdate: boolean): boolean {
  return canUpdate && project?.status === 'open';
}

export type StatusChangeResult = { ok: true; task: Task } | { ok: false; error: unknown };

export interface StatusChangeDeps {
  update: (id: number, body: { status: TaskStatus }) => Promise<Task>;
  /** Sostituisce il task nello stato locale (aggiornamento ottimistico, risposta del server o rollback). */
  apply: (task: Task) => void;
}

/**
 * Cambia lo stato con aggiornamento ottimistico: la scheda si sposta subito, poi viene sostituita dal task restituito
 * dal server (che ricalcola ore residue e completamento). Se il server rifiuta (es. PROJECT_CLOSED, TASK_NOT_EDITABLE)
 * il task torna esattamente com'era e l'errore viene restituito al chiamante, che lo notifica.
 */
export async function changeTaskStatus(task: Task, next: TaskStatus, deps: StatusChangeDeps): Promise<StatusChangeResult> {
  if (task.status === next) return { ok: true, task };
  deps.apply({ ...task, status: next });
  try {
    const saved = await deps.update(task.id, { status: next });
    deps.apply(saved);
    return { ok: true, task: saved };
  } catch (error) {
    deps.apply(task);
    return { ok: false, error };
  }
}
