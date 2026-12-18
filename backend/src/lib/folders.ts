// Cartelle dei task: gerarchia organizzativa con totali calcolati sui task discendenti (nessun monte ore proprio).
import { computeAllocation, computeExcess, computeProgress, round2 } from './progress';

export const MAX_FOLDER_DEPTH = 10;

export interface FolderNode {
  id: number;
  parentId: number | null;
}

/** Somme dei task collocati direttamente in una cartella. */
export interface HoursSum {
  plannedHours: number;
  allocatedHours: number;
  loggedHours: number;
  remainingHours: number;
  taskCount: number;
}

export const EMPTY_HOURS_SUM: HoursSum = { plannedHours: 0, allocatedHours: 0, loggedHours: 0, remainingHours: 0, taskCount: 0 };

export function addHours(a: HoursSum, b: HoursSum): HoursSum {
  return {
    plannedHours: a.plannedHours + b.plannedHours,
    allocatedHours: a.allocatedHours + b.allocatedHours,
    loggedHours: a.loggedHours + b.loggedHours,
    remainingHours: a.remainingHours + b.remainingHours,
    taskCount: a.taskCount + b.taskCount,
  };
}

function childrenOf(folders: FolderNode[]): Map<number | null, number[]> {
  const map = new Map<number | null, number[]>();
  for (const folder of folders) {
    const list = map.get(folder.parentId) ?? [];
    list.push(folder.id);
    map.set(folder.parentId, list);
  }
  return map;
}

/** Id della cartella e di tutte le sue sottocartelle (a qualsiasi livello). */
export function subtreeIds(folders: FolderNode[], rootId: number): Set<number> {
  const children = childrenOf(folders);
  const result = new Set<number>();
  const stack = [rootId];
  while (stack.length > 0) {
    const id = stack.pop()!;
    if (result.has(id)) continue;
    result.add(id);
    stack.push(...(children.get(id) ?? []));
  }
  return result;
}

/** Profondità della cartella (1 = in radice); i cicli eventuali nei dati non mandano in loop. */
export function folderDepth(folders: FolderNode[], id: number): number {
  const byId = new Map(folders.map((folder) => [folder.id, folder]));
  const seen = new Set<number>();
  let depth = 0;
  for (let current = byId.get(id); current && !seen.has(current.id); current = current.parentId === null ? undefined : byId.get(current.parentId)) {
    seen.add(current.id);
    depth += 1;
  }
  return depth;
}

/** Altezza del sottoalbero (1 = solo la cartella, senza figli). */
export function subtreeHeight(folders: FolderNode[], rootId: number): number {
  const children = childrenOf(folders);
  const visit = (id: number, seen: Set<number>): number => {
    if (seen.has(id)) return 0;
    const next = new Set(seen).add(id);
    return 1 + Math.max(0, ...(children.get(id) ?? []).map((child) => visit(child, next)));
  };
  return visit(rootId, new Set());
}

/** Spostare `id` sotto `parentId` creerebbe un ciclo (parent = se stessa o un suo discendente). */
export function wouldCreateCycle(folders: FolderNode[], id: number, parentId: number | null): boolean {
  return parentId !== null && subtreeIds(folders, id).has(parentId);
}

/** Percorso dalla radice alla cartella ("Assemblaggio/Gruppo/Carpenteria"), come elenco di nomi. */
export function folderPath(folders: (FolderNode & { name: string })[], id: number): string[] {
  const byId = new Map(folders.map((folder) => [folder.id, folder]));
  const path: string[] = [];
  const seen = new Set<number>();
  for (let current = byId.get(id); current && !seen.has(current.id); current = current.parentId === null ? undefined : byId.get(current.parentId)) {
    seen.add(current.id);
    path.unshift(current.name);
  }
  return path;
}

export interface FolderTotals {
  planned_hours: number;
  allocated_hours: number;
  unallocated_hours: number;
  logged_hours: number;
  remaining_hours: number;
  completion_pct: number;
  over_planned: boolean;
  excess_hours: number;
  task_count: number;
}

export function totalsOf(sum: HoursSum): FolderTotals {
  return {
    planned_hours: round2(sum.plannedHours),
    ...computeAllocation(sum.plannedHours, sum.allocatedHours),
    logged_hours: round2(sum.loggedHours),
    remaining_hours: round2(sum.remainingHours),
    completion_pct: computeProgress(sum.plannedHours, sum.loggedHours).completion_pct,
    ...computeExcess(sum.plannedHours, sum.loggedHours),
    task_count: sum.taskCount,
  };
}

/**
 * Totali di ogni cartella = somma dei task della cartella e di tutte le sottocartelle. Ogni task appartiene a una sola
 * cartella, quindi nessuna ora è contata due volte (e le somme del progetto restano quelle dei task).
 */
export function rollupFolders(folders: FolderNode[], direct: Map<number, HoursSum>): Map<number, FolderTotals> {
  const children = childrenOf(folders);
  const memo = new Map<number, HoursSum>();
  const sumOf = (id: number, seen: Set<number>): HoursSum => {
    const cached = memo.get(id);
    if (cached) return cached;
    if (seen.has(id)) return EMPTY_HOURS_SUM;
    const next = new Set(seen).add(id);
    const total = (children.get(id) ?? []).reduce((acc, child) => addHours(acc, sumOf(child, next)), direct.get(id) ?? EMPTY_HOURS_SUM);
    memo.set(id, total);
    return total;
  };
  return new Map(folders.map((folder) => [folder.id, totalsOf(sumOf(folder.id, new Set()))]));
}
