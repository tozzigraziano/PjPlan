// Collegamenti tra task: predecessori (start_linked_to_ids) e successori (end_linked_to_ids). Il ricalcolo delle date
// è del backend (POST /utils/calculate-dates e salvataggio del task); qui solo selezione, filtri e testi.
import type { CalculateDatesResult, Task } from '../api/types';

/** Task selezionabili come collegamento: dello stesso progetto, mai il task stesso, in ordine alfabetico. */
export function linkCandidates(tasks: readonly Task[], taskId: number | null, projectId: number): Task[] {
  return tasks
    .filter((item) => item.project_id === projectId && item.id !== taskId)
    .sort((a, b) => a.name.localeCompare(b.name) || a.id - b.id);
}

/** Filtro testuale (senza distinzione di maiuscole) sul nome; i task già selezionati restano sempre visibili. */
export function filterLinkCandidates(tasks: readonly Task[], query: string, selected: readonly number[]): Task[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [...tasks];
  return tasks.filter((task) => selected.includes(task.id) || task.name.toLowerCase().includes(needle));
}

export interface LinkSummary {
  /** Predecessori: il task inizia dopo la loro scadenza. */
  after: Task[];
  /** Successori: il task termina prima del loro inizio. */
  before: Task[];
}

/** Task collegati (predecessori e successori) risolti sui task del progetto; gli id sconosciuti sono ignorati. */
export function linkSummary(task: Pick<Task, 'start_linked_to_ids' | 'end_linked_to_ids'>, byId: ReadonlyMap<number, Task>): LinkSummary {
  const resolve = (ids: readonly number[]) => ids.map((id) => byId.get(id)).filter((item): item is Task => item !== undefined);
  return { after: resolve(task.start_linked_to_ids), before: resolve(task.end_linked_to_ids) };
}

export const hasLinks = (task: Pick<Task, 'start_linked_to_ids' | 'end_linked_to_ids'>): boolean =>
  task.start_linked_to_ids.length > 0 || task.end_linked_to_ids.length > 0;

export type RecalcOutcome = 'skipped' | 'unchanged' | 'changed';

/** Esito sintetico di POST /utils/calculate-dates per scegliere il messaggio da mostrare. */
export function recalcOutcome(result: Pick<CalculateDatesResult, 'skipped' | 'changed'>): RecalcOutcome {
  if (result.skipped) return 'skipped';
  return result.changed.length > 0 ? 'changed' : 'unchanged';
}

/** Nomi dei task con vincoli incompatibili (id → nome, id sconosciuti come #id). */
export function conflictNames(conflicts: readonly number[], byId: ReadonlyMap<number, Task>): string[] {
  return conflicts.map((id) => byId.get(id)?.name ?? `#${id}`);
}
