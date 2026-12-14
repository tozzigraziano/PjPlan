/**
 * Logica pura dei collegamenti tra task (specifica, sezione 8 `POST /utils/calculate-dates`).
 *
 * Interpretazione documentata (la specifica non definisce il significato di start_linked_to / end_linked_to):
 * - collegamento "inizio" (kind = start): i task collegati sono PREDECESSORI (finish-to-start):
 *   start_date = giorno successivo alla scadenza PIÙ TARDA tra i predecessori che hanno una due_date;
 * - collegamento "fine" (kind = end): i task collegati sono SUCCESSORI:
 *   due_date = giorno precedente all'inizio PIÙ VICINO tra i successori che hanno una start_date.
 * Le ore pianificate non vengono mai toccate; i collegati senza la data necessaria sono ignorati.
 * Un task non modificabile (completato/annullato) fa solo da sorgente: le sue date non vengono ricalcolate.
 */
import { addDays } from './dates';

export type LinkKind = 'start' | 'end';

export interface LinkEdge {
  taskId: number;
  linkedTaskId: number;
  kind: LinkKind;
}

export interface LinkTask {
  id: number;
  startDate: string | null;
  dueDate: string | null;
  /** Falso per task completati/annullati: le loro date non sono ricalcolate. */
  editable: boolean;
}

export interface DateChange {
  taskId: number;
  startDate: string | null;
  dueDate: string | null;
}

export interface LinkRecalculation {
  changes: DateChange[];
  /** Task con vincoli incompatibili (date ricalcolate in conflitto tra loro): lasciati invariati. */
  conflicts: number[];
}

/** Archi di precedenza "prima → dopo": start = collegato→task, end = task→collegato. */
export function precedenceEdges(links: readonly LinkEdge[]): [number, number][] {
  return links.map((link): [number, number] =>
    link.kind === 'start' ? [link.linkedTaskId, link.taskId] : [link.taskId, link.linkedTaskId],
  );
}

/** Ordine topologico (predecessori prima); i nodi in un eventuale ciclo sono accodati in ordine di id. */
function topologicalOrder(ids: readonly number[], links: readonly LinkEdge[]): number[] {
  const indegree = new Map(ids.map((id) => [id, 0]));
  const next = new Map<number, number[]>();
  for (const [from, to] of precedenceEdges(links)) {
    if (!indegree.has(from) || !indegree.has(to)) continue;
    indegree.set(to, indegree.get(to)! + 1);
    next.set(from, [...(next.get(from) ?? []), to]);
  }
  const queue = ids.filter((id) => indegree.get(id) === 0).sort((a, b) => a - b);
  const order: number[] = [];
  while (queue.length > 0) {
    const id = queue.shift()!;
    order.push(id);
    for (const to of next.get(id) ?? []) {
      indegree.set(to, indegree.get(to)! - 1);
      if (indegree.get(to) === 0) queue.push(to);
    }
  }
  const placed = new Set(order);
  return [...order, ...ids.filter((id) => !placed.has(id)).sort((a, b) => a - b)];
}

/** Restituisce gli id dei task coinvolti in un ciclo di precedenza (o a valle di uno), oppure null. */
export function findLinkCycle(links: readonly LinkEdge[]): number[] | null {
  const ids = [...new Set(links.flatMap((link) => [link.taskId, link.linkedTaskId]))];
  const indegree = new Map(ids.map((id) => [id, 0]));
  const next = new Map<number, number[]>();
  for (const [from, to] of precedenceEdges(links)) {
    indegree.set(to, indegree.get(to)! + 1);
    next.set(from, [...(next.get(from) ?? []), to]);
  }
  const queue = ids.filter((id) => indegree.get(id) === 0);
  const visited = new Set<number>();
  while (queue.length > 0) {
    const id = queue.pop()!;
    visited.add(id);
    for (const to of next.get(id) ?? []) {
      indegree.set(to, indegree.get(to)! - 1);
      if (indegree.get(to) === 0) queue.push(to);
    }
  }
  const stuck = ids.filter((id) => !visited.has(id));
  return stuck.length > 0 ? stuck : null;
}

/** Task la cui data dipende (anche indirettamente) da quella dei task indicati, compresi i task stessi. */
export function dependentsClosure(links: readonly LinkEdge[], seeds: Iterable<number>): Set<number> {
  const dependents = new Map<number, number[]>();
  for (const link of links) dependents.set(link.linkedTaskId, [...(dependents.get(link.linkedTaskId) ?? []), link.taskId]);
  const result = new Set<number>(seeds);
  const stack = [...result];
  while (stack.length > 0) {
    for (const id of dependents.get(stack.pop()!) ?? []) {
      if (!result.has(id)) {
        result.add(id);
        stack.push(id);
      }
    }
  }
  return result;
}

/**
 * Ricalcola le date dei task in `scope` dai collegamenti, propagando in ordine topologico fino a stabilità
 * (con un tetto sul numero di passate che protegge da cicli già presenti nei dati).
 */
export function computeLinkedDates(
  tasks: readonly LinkTask[],
  links: readonly LinkEdge[],
  scope: ReadonlySet<number>,
): LinkRecalculation {
  const state = new Map(tasks.map((task) => [task.id, { start: task.startDate, due: task.dueDate }]));
  const editable = new Map(tasks.map((task) => [task.id, task.editable]));
  const predecessors = new Map<number, number[]>();
  const successors = new Map<number, number[]>();
  for (const link of links) {
    if (!state.has(link.taskId) || !state.has(link.linkedTaskId)) continue;
    const map = link.kind === 'start' ? predecessors : successors;
    map.set(link.taskId, [...(map.get(link.taskId) ?? []), link.linkedTaskId]);
  }

  const dues = (id: number) =>
    (predecessors.get(id) ?? []).map((p) => state.get(p)!.due).filter((d): d is string => d !== null);
  const starts = (id: number) =>
    (successors.get(id) ?? []).map((s) => state.get(s)!.start).filter((d): d is string => d !== null);

  const order = topologicalOrder(
    tasks.map((task) => task.id),
    links,
  );
  const targets = order.filter((id) => scope.has(id) && editable.get(id));
  let conflicts = new Set<number>();

  for (let pass = 0; pass < tasks.length + 2; pass++) {
    let changed = false;
    conflicts = new Set();

    for (const id of targets) {
      const candidates = dues(id);
      if (candidates.length === 0) continue;
      const start = addDays(candidates.reduce((a, b) => (a > b ? a : b)), 1);
      const current = state.get(id)!;
      if (current.start === start) continue;
      const successorStarts = starts(id);
      // Se la scadenza è vincolata dai successori e il nuovo inizio la supera, i vincoli sono incompatibili
      const dueLimit = successorStarts.length > 0 ? addDays(successorStarts.reduce((a, b) => (a < b ? a : b)), -1) : null;
      if (dueLimit !== null && start > dueLimit) {
        conflicts.add(id);
        continue;
      }
      if (current.due !== null && start > current.due) current.due = dueLimit ?? start;
      current.start = start;
      changed = true;
    }

    for (const id of [...targets].reverse()) {
      const candidates = starts(id);
      if (candidates.length === 0) continue;
      const due = addDays(candidates.reduce((a, b) => (a < b ? a : b)), -1);
      const current = state.get(id)!;
      if (current.due === due) continue;
      const predecessorDues = dues(id);
      const startLimit = predecessorDues.length > 0 ? addDays(predecessorDues.reduce((a, b) => (a > b ? a : b)), 1) : null;
      if (startLimit !== null && due < startLimit) {
        conflicts.add(id);
        continue;
      }
      if (current.start !== null && due < current.start) current.start = startLimit ?? due;
      current.due = due;
      changed = true;
    }

    if (!changed) break;
  }

  const changes: DateChange[] = [];
  for (const task of tasks) {
    if (!scope.has(task.id)) continue;
    const current = state.get(task.id)!;
    if (current.start !== task.startDate || current.due !== task.dueDate) {
      changes.push({ taskId: task.id, startDate: current.start, dueDate: current.due });
    }
  }
  return { changes, conflicts: [...conflicts].sort((a, b) => a - b) };
}
