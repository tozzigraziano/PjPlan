// Trascinamento di task e cartelle nell'elenco del progetto (feedback 50): calcolo puro di cosa succede a un rilascio.
import type { Task, TaskFolder } from '../api/types';
import { folderSubtree } from './taskFolders';

export const MAX_FOLDER_DEPTH = 10;

export type DragItem = { kind: 'task'; id: number } | { kind: 'folder'; id: number };

export type DropPosition = 'before' | 'after';

/** Dove si rilascia: su un task (prima/dopo di esso), su una cartella (dentro) o sull'intestazione di una revisione (radice). */
export type DropTarget =
  | { kind: 'task'; id: number; position: DropPosition }
  | { kind: 'folder'; id: number }
  | { kind: 'revision'; id: number | null };

/** Corpo di `PUT /tasks/:id/move`. */
export interface TaskMove {
  revision_id: number | null;
  folder_id: number | null;
  before_task_id: number | null;
}

/** Corpo di `PUT /folders/:id`; `revision_id` solo quando la destinazione è la radice di una revisione. */
export interface FolderMove {
  parent_id: number | null;
  revision_id?: number | null;
  before_folder_id: null;
}

const byOrder = (a: Task, b: Task) => a.sort_order - b.sort_order || a.id - b.id;

/** Metà superiore della riga = "prima", metà inferiore = "dopo". */
export const dropPosition = (clientY: number, rect: { top: number; height: number }): DropPosition =>
  clientY < rect.top + rect.height / 2 ? 'before' : 'after';

/**
 * Spostamento di un task rilasciato su `target`; null se il rilascio non ha senso (su se stesso).
 * Su un task: stesso contenitore (revisione + cartella) del task bersaglio, prima o dopo di esso. Su una cartella: in
 * fondo alla cartella (con la sua revisione). Su una revisione: in fondo alla radice della revisione.
 */
export function planTaskDrop(taskId: number, target: DropTarget, tasks: readonly Task[], folders: readonly TaskFolder[]): TaskMove | null {
  if (target.kind === 'task') {
    if (target.id === taskId) return null;
    const anchor = tasks.find((task) => task.id === target.id);
    if (!anchor) return null;
    const siblings = tasks
      .filter((task) => task.id !== taskId && task.revision_id === anchor.revision_id && task.folder_id === anchor.folder_id)
      .sort(byOrder);
    const index = siblings.findIndex((task) => task.id === anchor.id);
    const before = target.position === 'before' ? anchor.id : (siblings[index + 1]?.id ?? null);
    return { revision_id: anchor.revision_id, folder_id: anchor.folder_id, before_task_id: before };
  }
  if (target.kind === 'folder') {
    const folder = folders.find((item) => item.id === target.id);
    return folder ? { revision_id: folder.revision_id, folder_id: folder.id, before_task_id: null } : null;
  }
  return { revision_id: target.id, folder_id: null, before_task_id: null };
}

function folderDepth(folders: readonly TaskFolder[], id: number): number {
  const byId = new Map(folders.map((folder) => [folder.id, folder]));
  const seen = new Set<number>();
  let depth = 0;
  for (let current = byId.get(id); current && !seen.has(current.id); current = current.parent_id === null ? undefined : byId.get(current.parent_id)) {
    seen.add(current.id);
    depth += 1;
  }
  return depth;
}

function subtreeHeight(folders: readonly TaskFolder[], id: number, seen: ReadonlySet<number> = new Set()): number {
  if (seen.has(id)) return 0;
  const next = new Set(seen).add(id);
  return 1 + Math.max(0, ...folders.filter((folder) => folder.parent_id === id).map((folder) => subtreeHeight(folders, folder.id, next)));
}

/**
 * Spostamento di una cartella rilasciata su `target`; null se non consentito: su se stessa o su una sua sottocartella
 * (ciclo), su un task, su un nuovo padre che supererebbe i 10 livelli o quando la cartella è già lì.
 * Su una cartella diventa sua sottocartella; sull'intestazione di una revisione va nella radice di quella revisione.
 */
export function planFolderDrop(folderId: number, target: DropTarget, folders: readonly TaskFolder[]): FolderMove | null {
  const folder = folders.find((item) => item.id === folderId);
  if (!folder || target.kind === 'task') return null;
  if (target.kind === 'folder') {
    const parent = folders.find((item) => item.id === target.id);
    if (!parent || parent.id === folder.parent_id) return null;
    if (folderSubtree([...folders], folder.id).has(parent.id)) return null;
    if (folderDepth(folders, parent.id) + subtreeHeight(folders, folder.id) > MAX_FOLDER_DEPTH) return null;
    return { parent_id: parent.id, before_folder_id: null };
  }
  if (folder.parent_id === null && folder.revision_id === target.id) return null;
  return { parent_id: null, revision_id: target.id, before_folder_id: null };
}

/** Task davanti al quale mettere il task con le frecce su/giù (null = in fondo); undefined se non si può spostare. */
export function arrowAnchor(siblingIds: readonly number[], index: number, direction: -1 | 1): number | null | undefined {
  const target = index + direction;
  if (index < 0 || target < 0 || target >= siblingIds.length) return undefined;
  return direction === -1 ? siblingIds[target] : (siblingIds[target + 1] ?? null);
}
