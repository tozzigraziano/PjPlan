import type { Task, TaskFolder } from '../api/types';

const byOrder = <T extends { sort_order: number; id: number }>(a: T, b: T) => a.sort_order - b.sort_order || a.id - b.id;

export interface FolderNode {
  folder: TaskFolder;
  depth: number;
  folders: FolderNode[];
  /** Task collocati direttamente nella cartella (non quelli delle sottocartelle). */
  tasks: Task[];
}

export interface RevisionTree {
  folders: FolderNode[];
  /** Task nella radice della revisione (senza cartella). */
  tasks: Task[];
}

/**
 * Struttura cartelle/task di una revisione (null = task senza revisione): cartelle di primo livello e task senza
 * cartella nella radice; i task con una cartella inesistente o di un'altra revisione ricadono nella radice.
 */
export function buildRevisionTree(folders: TaskFolder[], tasks: Task[], revisionId: number | null): RevisionTree {
  const inRevision = folders.filter((folder) => folder.revision_id === revisionId);
  const ids = new Set(inRevision.map((folder) => folder.id));
  const children = new Map<number | null, TaskFolder[]>();
  for (const folder of inRevision) {
    const parent = folder.parent_id !== null && ids.has(folder.parent_id) ? folder.parent_id : null;
    children.set(parent, [...(children.get(parent) ?? []), folder]);
  }
  const tasksIn = new Map<number | null, Task[]>();
  for (const task of tasks) {
    const folder = task.folder_id !== null && ids.has(task.folder_id) ? task.folder_id : null;
    tasksIn.set(folder, [...(tasksIn.get(folder) ?? []), task]);
  }
  const visit = (parent: number | null, depth: number, seen: Set<number>): FolderNode[] =>
    (children.get(parent) ?? [])
      .filter((folder) => !seen.has(folder.id))
      .sort(byOrder)
      .map((folder) => ({
        folder,
        depth,
        folders: visit(folder.id, depth + 1, new Set(seen).add(folder.id)),
        tasks: [...(tasksIn.get(folder.id) ?? [])].sort(byOrder),
      }));
  return { folders: visit(null, 0, new Set()), tasks: [...(tasksIn.get(null) ?? [])].sort(byOrder) };
}

/** Nodi dell'albero in ordine di visualizzazione, saltando il contenuto delle cartelle chiuse. */
export function flattenFolders(nodes: FolderNode[], collapsed: ReadonlySet<number>): FolderNode[] {
  return nodes.flatMap((node) => [node, ...(collapsed.has(node.folder.id) ? [] : flattenFolders(node.folders, collapsed))]);
}

export function folderPathNames(folders: TaskFolder[], folderId: number | null): string[] {
  const byId = new Map(folders.map((folder) => [folder.id, folder]));
  const path: string[] = [];
  const seen = new Set<number>();
  for (let current = folderId === null ? undefined : byId.get(folderId); current && !seen.has(current.id); current = current.parent_id === null ? undefined : byId.get(current.parent_id)) {
    seen.add(current.id);
    path.unshift(current.name);
  }
  return path;
}

/** Id della cartella e di tutte le sue sottocartelle. */
export function folderSubtree(folders: TaskFolder[], rootId: number): Set<number> {
  const result = new Set<number>();
  const stack = [rootId];
  while (stack.length > 0) {
    const id = stack.pop()!;
    if (result.has(id)) continue;
    result.add(id);
    for (const folder of folders) if (folder.parent_id === id) stack.push(folder.id);
  }
  return result;
}

export interface FolderOption {
  id: number;
  label: string;
}

/**
 * Cartelle scelte in un elenco (revisione del task o della cartella), con il percorso completo come etichetta;
 * `exclude` toglie una cartella e le sue sottocartelle (per spostare una cartella senza creare cicli).
 */
export function folderOptions(folders: TaskFolder[], revisionId: number | null, exclude?: number | null): FolderOption[] {
  const excluded = exclude === null || exclude === undefined ? new Set<number>() : folderSubtree(folders, exclude);
  return folders
    .filter((folder) => folder.revision_id === revisionId && !excluded.has(folder.id))
    .map((folder) => ({ id: folder.id, label: folderPathNames(folders, folder.id).join(' / ') }))
    .sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true, sensitivity: 'base' }));
}
