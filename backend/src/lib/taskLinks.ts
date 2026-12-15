/**
 * Logica pura dei collegamenti tra task (specifica, sezione 8 `POST /utils/calculate-dates`).
 *
 * Interpretazione documentata (la specifica non definisce il significato di start_linked_to / end_linked_to):
 * - collegamento "inizio" (kind = start): i task collegati sono PREDECESSORI (finish-to-start):
 *   start_date = primo giorno lavorativo dopo la scadenza PIÙ TARDA tra i predecessori che hanno una due_date;
 * - collegamento "fine" (kind = end): i task collegati sono SUCCESSORI:
 *   due_date = ultimo giorno lavorativo prima dell'inizio PIÙ VICINO tra i successori che hanno una start_date.
 * L'altra data del task (scadenza per i collegamenti "inizio", inizio per quelli "fine") è CALCOLATA dalle ore
 * pianificate quando manca o è incoerente (scadenza < inizio): durata in giorni lavorativi =
 * ceil(planned_hours / ore giornaliere del luogo di esecuzione), almeno 1; così le date si propagano lungo le
 * catene di task. Una data già coerente non viene toccata. Giorni lavorativi del task: lun-ven, più sabato/domenica
 * con `saturday_work`/`sunday_work`, escluse le festività (salvo `holiday_work`).
 * Le ore pianificate non vengono mai toccate; i collegati senza la data necessaria sono ignorati.
 * Un task non modificabile (completato/annullato) fa solo da sorgente: le sue date non vengono ricalcolate.
 */
import { addDays, dayOfWeek } from './dates';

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
  /** Ore pianificate (0/assenti: durata di un giorno). */
  plannedHours?: number;
  /** Ore giornaliere per il luogo di esecuzione del task (default 8). */
  dailyHours?: number;
  saturdayWork?: boolean;
  sundayWork?: boolean;
  holidayWork?: boolean;
  /** Sede del task, per le festività locali di sede. */
  plantId?: number | null;
}

export interface WorkCalendarOptions {
  /** Festività valide per i task della sede indicata (null = nessuna sede). */
  holidays?: (plantId: number | null) => ReadonlySet<string>;
}

const DEFAULT_DAILY_HOURS = 8;
const MAX_SCAN_DAYS = 4000;

function isWorkingDay(task: LinkTask, date: string, options: WorkCalendarOptions): boolean {
  const dow = dayOfWeek(date);
  if (dow === 0 && !task.sundayWork) return false;
  if (dow === 6 && !task.saturdayWork) return false;
  return task.holidayWork === true || !options.holidays?.(task.plantId ?? null).has(date);
}

/** Primo giorno lavorativo >= date (date stessa se non ne esiste uno entro il limite di ricerca). */
function rollForward(task: LinkTask, date: string, options: WorkCalendarOptions): string {
  let day = date;
  for (let i = 0; i < MAX_SCAN_DAYS; i++, day = addDays(day, 1)) if (isWorkingDay(task, day, options)) return day;
  return date;
}

/** Ultimo giorno lavorativo <= date. */
function rollBack(task: LinkTask, date: string, options: WorkCalendarOptions): string {
  let day = date;
  for (let i = 0; i < MAX_SCAN_DAYS; i++, day = addDays(day, -1)) if (isWorkingDay(task, day, options)) return day;
  return date;
}

/** Durata del task in giorni lavorativi, dalle ore pianificate e dalle ore giornaliere (minimo 1). */
export function taskDurationDays(task: Pick<LinkTask, 'plannedHours' | 'dailyHours'>): number {
  const daily = task.dailyHours && task.dailyHours > 0 ? task.dailyHours : DEFAULT_DAILY_HOURS;
  return Math.max(1, Math.ceil((task.plannedHours ?? 0) / daily - 1e-9));
}

/** Ultimo giorno di un task che inizia (in un giorno lavorativo) a `start`; `start` è il giorno 1. */
function finishFrom(task: LinkTask, start: string, options: WorkCalendarOptions): string {
  let day = start;
  let remaining = taskDurationDays(task) - 1;
  for (let i = 0; remaining > 0 && i < MAX_SCAN_DAYS; i++) {
    day = addDays(day, 1);
    if (isWorkingDay(task, day, options)) remaining--;
  }
  return day;
}

/** Primo giorno di un task che termina (in un giorno lavorativo) a `due`; `due` è l'ultimo giorno. */
function startFrom(task: LinkTask, due: string, options: WorkCalendarOptions): string {
  let day = due;
  let remaining = taskDurationDays(task) - 1;
  for (let i = 0; remaining > 0 && i < MAX_SCAN_DAYS; i++) {
    day = addDays(day, -1);
    if (isWorkingDay(task, day, options)) remaining--;
  }
  return day;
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
  options: WorkCalendarOptions = {},
): LinkRecalculation {
  const state = new Map(tasks.map((task) => [task.id, { start: task.startDate, due: task.dueDate }]));
  const byId = new Map(tasks.map((task) => [task.id, task]));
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
      const task = byId.get(id)!;
      const current = state.get(id)!;
      const start = rollForward(task, addDays(candidates.reduce((a, b) => (a > b ? a : b)), 1), options);
      const successorStarts = starts(id);
      // Se la scadenza è vincolata dai successori e il nuovo inizio la supera, i vincoli sono incompatibili
      const dueLimit =
        successorStarts.length > 0 ? rollBack(task, addDays(successorStarts.reduce((a, b) => (a < b ? a : b)), -1), options) : null;
      if (dueLimit !== null && start > dueLimit) {
        conflicts.add(id);
        continue;
      }
      let due = current.due;
      if (due === null || due < start) {
        due = finishFrom(task, start, options);
        if (dueLimit !== null && due > dueLimit) due = dueLimit;
      }
      if (current.start !== start || current.due !== due) {
        current.start = start;
        current.due = due;
        changed = true;
      }
    }

    for (const id of [...targets].reverse()) {
      const candidates = starts(id);
      if (candidates.length === 0) continue;
      const task = byId.get(id)!;
      const current = state.get(id)!;
      const due = rollBack(task, addDays(candidates.reduce((a, b) => (a < b ? a : b)), -1), options);
      const predecessorDues = dues(id);
      const startLimit =
        predecessorDues.length > 0 ? rollForward(task, addDays(predecessorDues.reduce((a, b) => (a > b ? a : b)), 1), options) : null;
      if (startLimit !== null && due < startLimit) {
        conflicts.add(id);
        continue;
      }
      let start = current.start;
      if (start === null || start > due) {
        start = startFrom(task, due, options);
        if (startLimit !== null && start < startLimit) start = startLimit;
      }
      if (current.start !== start || current.due !== due) {
        current.start = start;
        current.due = due;
        changed = true;
      }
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
