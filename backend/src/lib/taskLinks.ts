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
 * Le ore pianificate non vengono mai toccate. Un collegato con UNA SOLA data non è più ignorato (feedback 55): la data
 * mancante si deduce solo per il calcolo (senza scriverla sul task collegato) dalla data nota, dalle ore rimanenti
 * (pianificate − consuntivate) non ancora coperte dagli slot, dai giorni lavorativi/festività della sede e dalla
 * capacità giornaliera delle risorse assegnate (altrimenti le ore del luogo di esecuzione); gli slot estendono la
 * data dedotta (inizio ≤ primo slot, fine ≥ ultimo slot). I collegati senza alcuna data sono ignorati.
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
  /** Ore rimanenti del monte ore (max(0, pianificate − consuntivate)); se assenti si usano le pianificate. */
  remainingHours?: number;
  /** Ore già assegnate negli slot (coperte dalle date degli slot, non da collocare). */
  allocatedHours?: number;
  /** Primo inizio / ultima fine degli slot del task. */
  slotStart?: string | null;
  slotEnd?: string | null;
  /** Ore giornaliere complessive delle risorse assegnate (somma, con % di carico); 0/assenti: ore del luogo. */
  assignedDailyHours?: number;
  /** Date scritte dal calcolo (non dall'utente): vengono ricalcolate dalle ore invece di essere considerate "coerenti". */
  startAuto?: boolean;
  dueAuto?: boolean;
  /** Date appena indicate a mano dall'utente: in questo calcolo il task non le sovrascrive. */
  pinStart?: boolean;
  pinDue?: boolean;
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

/** Giorni lavorativi necessari per `hours` ore con `perDay` ore al giorno (minimo 1). */
function daysFor(hours: number, perDay: number): number {
  return Math.max(1, Math.ceil(Math.max(0, hours) / perDay - 1e-9));
}

/** Ore giornaliere con cui smaltire le ore ancora da collocare: capacità delle risorse assegnate, altrimenti del luogo. */
function placementDailyHours(task: LinkTask): number {
  if (task.assignedDailyHours && task.assignedDailyHours > 0) return task.assignedDailyHours;
  return task.dailyHours && task.dailyHours > 0 ? task.dailyHours : DEFAULT_DAILY_HOURS;
}

/**
 * Inizio "effettivo" di un task con la sola scadenza (feedback 55): si risale dalla scadenza (arretrata al giorno
 * lavorativo della sede) consumando le ore ancora da collocare (rimanenti − già allocate negli slot) sui giorni
 * utili; se ci sono slot, l'inizio non è dopo il primo slot. Non viene scritto sul task.
 */
function derivedStart(task: LinkTask, due: string, options: WorkCalendarOptions): string {
  const anchor = rollBack(task, due, options);
  const remaining = task.remainingHours ?? task.plannedHours ?? 0;
  const unallocated = Math.max(0, remaining - (task.allocatedHours ?? 0));
  const back = unallocated > 1e-9 || !task.slotStart ? startFrom(task, anchor, options, daysFor(unallocated, placementDailyHours(task))) : null;
  return [back, task.slotStart ?? null, anchor].filter((d): d is string => d !== null).reduce((a, b) => (a < b ? a : b));
}

/** Scadenza "effettiva" di un task con il solo inizio (specchio di `derivedStart`, in avanti). */
function derivedDue(task: LinkTask, start: string, options: WorkCalendarOptions): string {
  const anchor = rollForward(task, start, options);
  const remaining = task.remainingHours ?? task.plannedHours ?? 0;
  const unallocated = Math.max(0, remaining - (task.allocatedHours ?? 0));
  const forward = unallocated > 1e-9 || !task.slotEnd ? finishFrom(task, anchor, options, daysFor(unallocated, placementDailyHours(task))) : null;
  return [forward, task.slotEnd ?? null, anchor].filter((d): d is string => d !== null).reduce((a, b) => (a > b ? a : b));
}

/** Ultimo giorno di un task che inizia (in un giorno lavorativo) a `start`; `start` è il giorno 1. */
function finishFrom(task: LinkTask, start: string, options: WorkCalendarOptions, days = taskDurationDays(task)): string {
  let day = start;
  let remaining = days - 1;
  for (let i = 0; remaining > 0 && i < MAX_SCAN_DAYS; i++) {
    day = addDays(day, 1);
    if (isWorkingDay(task, day, options)) remaining--;
  }
  return day;
}

/** Primo giorno di un task che termina (in un giorno lavorativo) a `due`; `due` è l'ultimo giorno. */
function startFrom(task: LinkTask, due: string, options: WorkCalendarOptions, days = taskDurationDays(task)): string {
  let day = due;
  let remaining = days - 1;
  for (let i = 0; remaining > 0 && i < MAX_SCAN_DAYS; i++) {
    day = addDays(day, -1);
    if (isWorkingDay(task, day, options)) remaining--;
  }
  return day;
}

export interface SlotSummaryInput {
  taskId: number;
  resourceId: number;
  startDate: string;
  endDate: string;
  allocatedHours: number;
  loadPct: number;
  hoursPerDay: number;
}

/** Per task: ore allocate, primo inizio/ultima fine degli slot, capacità giornaliera delle risorse assegnate. */
export function slotSummaries(
  slots: readonly SlotSummaryInput[],
): Map<number, Required<Pick<LinkTask, 'allocatedHours' | 'assignedDailyHours'>> & { slotStart: string; slotEnd: string }> {
  const perResource = new Map<number, Map<number, number>>();
  const result = new Map<number, { allocatedHours: number; assignedDailyHours: number; slotStart: string; slotEnd: string }>();
  for (const slot of slots) {
    const info = result.get(slot.taskId) ?? { allocatedHours: 0, assignedDailyHours: 0, slotStart: slot.startDate, slotEnd: slot.endDate };
    info.allocatedHours += slot.allocatedHours;
    if (slot.startDate < info.slotStart) info.slotStart = slot.startDate;
    if (slot.endDate > info.slotEnd) info.slotEnd = slot.endDate;
    result.set(slot.taskId, info);
    // una risorsa conta una volta sola (con il carico più alto tra i suoi slot)
    const resources = perResource.get(slot.taskId) ?? new Map<number, number>();
    resources.set(slot.resourceId, Math.max(resources.get(slot.resourceId) ?? 0, (slot.hoursPerDay * slot.loadPct) / 100));
    perResource.set(slot.taskId, resources);
  }
  for (const [taskId, resources] of perResource) {
    result.get(taskId)!.assignedDailyHours = [...resources.values()].reduce((a, b) => a + b, 0);
  }
  return result;
}

export interface DateChange {
  taskId: number;
  startDate: string | null;
  dueDate: string | null;
  startAuto: boolean;
  dueAuto: boolean;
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
  const state = new Map(
    tasks.map((task) => [
      task.id,
      { start: task.startDate, due: task.dueDate, autoStart: task.startAuto === true, autoDue: task.dueAuto === true },
    ]),
  );
  const byId = new Map(tasks.map((task) => [task.id, task]));
  const editable = new Map(tasks.map((task) => [task.id, task.editable]));
  const predecessors = new Map<number, number[]>();
  const successors = new Map<number, number[]>();
  for (const link of links) {
    if (!state.has(link.taskId) || !state.has(link.linkedTaskId)) continue;
    const map = link.kind === 'start' ? predecessors : successors;
    map.set(link.taskId, [...(map.get(link.taskId) ?? []), link.linkedTaskId]);
  }

  // Data "effettiva" di un task collegato: se ne ha una sola, l'altra si deduce dalle ore (feedback 55)
  const effectiveDue = (id: number): string | null => {
    const s = state.get(id)!;
    return s.due ?? (s.start ? derivedDue(byId.get(id)!, s.start, options) : null);
  };
  const effectiveStart = (id: number): string | null => {
    const s = state.get(id)!;
    return s.start ?? (s.due ? derivedStart(byId.get(id)!, s.due, options) : null);
  };
  const dues = (id: number) =>
    (predecessors.get(id) ?? []).map(effectiveDue).filter((d): d is string => d !== null);
  const starts = (id: number) =>
    (successors.get(id) ?? []).map(effectiveStart).filter((d): d is string => d !== null);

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
      const pinStart = task.pinStart === true && current.start !== null;
      const pinDue = task.pinDue === true && current.due !== null;
      const start = pinStart
        ? current.start!
        : rollForward(task, addDays(candidates.reduce((a, b) => (a > b ? a : b)), 1), options);
      const successorStarts = starts(id);
      // Se la scadenza è vincolata dai successori e il nuovo inizio la supera, i vincoli sono incompatibili
      const dueLimit =
        successorStarts.length > 0 ? rollBack(task, addDays(successorStarts.reduce((a, b) => (a < b ? a : b)), -1), options) : null;
      if (!pinStart && dueLimit !== null && start > dueLimit) {
        conflicts.add(id);
        continue;
      }
      let due = current.due;
      let autoDue = current.autoDue;
      if (!pinDue) {
        if (autoDue && dueLimit !== null && dueLimit >= start) {
          // la scadenza calcolata di un task con successori è quella imposta dai successori (la fissa anche il passo "fine")
          due = dueLimit;
        } else if (due === null || due < start || autoDue) {
          due = finishFrom(task, start, options);
          if (dueLimit !== null && due > dueLimit) due = dueLimit;
          autoDue = true;
        }
      }
      if (current.start !== start || current.due !== due || current.autoDue !== autoDue) {
        current.autoStart = current.start !== start && !pinStart ? true : current.autoStart;
        current.start = start;
        current.due = due;
        current.autoDue = autoDue;
        changed = true;
      }
    }

    for (const id of [...targets].reverse()) {
      const candidates = starts(id);
      if (candidates.length === 0) continue;
      const task = byId.get(id)!;
      const current = state.get(id)!;
      const pinStart = task.pinStart === true && current.start !== null;
      const pinDue = task.pinDue === true && current.due !== null;
      const due = pinDue
        ? current.due!
        : rollBack(task, addDays(candidates.reduce((a, b) => (a < b ? a : b)), -1), options);
      const predecessorDues = dues(id);
      const startLimit =
        predecessorDues.length > 0 ? rollForward(task, addDays(predecessorDues.reduce((a, b) => (a > b ? a : b)), 1), options) : null;
      if (!pinDue && startLimit !== null && due < startLimit) {
        conflicts.add(id);
        continue;
      }
      let start = current.start;
      let autoStart = current.autoStart;
      if (!pinStart && (start === null || start > due || autoStart)) {
        if (autoStart && startLimit !== null && startLimit <= due) {
          start = startLimit;
        } else {
          start = startFrom(task, due, options);
          if (startLimit !== null && start < startLimit) start = startLimit;
        }
        autoStart = true;
      }
      if (current.start !== start || current.due !== due || current.autoStart !== autoStart) {
        current.autoDue = current.due !== due && !pinDue ? true : current.autoDue;
        current.start = start;
        current.due = due;
        current.autoStart = autoStart;
        changed = true;
      }
    }

    if (!changed) break;
  }

  const changes: DateChange[] = [];
  for (const task of tasks) {
    if (!scope.has(task.id)) continue;
    const current = state.get(task.id)!;
    if (
      current.start !== task.startDate ||
      current.due !== task.dueDate ||
      current.autoStart !== (task.startAuto === true) ||
      current.autoDue !== (task.dueAuto === true)
    ) {
      changes.push({
        taskId: task.id,
        startDate: current.start,
        dueDate: current.due,
        startAuto: current.autoStart,
        dueAuto: current.autoDue,
      });
    }
  }
  return { changes, conflicts: [...conflicts].sort((a, b) => a - b) };
}
