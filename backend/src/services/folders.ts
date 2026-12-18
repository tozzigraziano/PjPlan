// Cartelle dei task (feedback 48): validazioni, totali calcolati e collocazione dei task nelle cartelle.
import type { Prisma, Task, TaskFolder } from '@prisma/client';
import { conflict, notFound, unprocessable } from '../lib/errors';
import { placeBefore } from '../lib/ordering';
import {
  EMPTY_HOURS_SUM,
  MAX_FOLDER_DEPTH,
  folderDepth,
  rollupFolders,
  subtreeHeight,
  subtreeIds,
  wouldCreateCycle,
  type FolderTotals,
  type HoursSum,
} from '../lib/folders';
import type { Db } from './calendar';
import { allocatedHoursByTask } from './tasks';

export async function findFolder(db: Db, folderId: number): Promise<TaskFolder> {
  const folder = await db.taskFolder.findUnique({ where: { id: folderId } });
  if (!folder) throw notFound('Folder not found');
  return folder;
}

export function serializeFolder(folder: TaskFolder, totals?: FolderTotals) {
  return {
    id: folder.id,
    project_id: folder.projectId,
    revision_id: folder.revisionId,
    parent_id: folder.parentId,
    name: folder.name,
    sort_order: folder.sortOrder,
    ...(totals ?? {}),
    created_at: folder.createdAt,
    updated_at: folder.updatedAt,
  };
}

/** Ore dei task collocati direttamente in ciascuna cartella del progetto (task senza cartella esclusi). */
async function directHours(db: Db, projectId: number): Promise<Map<number, HoursSum>> {
  const tasks = await db.task.findMany({
    where: { projectId, folderId: { not: null } },
    select: { id: true, folderId: true, plannedHours: true, loggedHours: true, remainingHours: true },
  });
  const allocated = await allocatedHoursByTask(
    db,
    tasks.map((task) => task.id),
  );
  const sums = new Map<number, HoursSum>();
  for (const task of tasks) {
    const sum = sums.get(task.folderId!) ?? EMPTY_HOURS_SUM;
    sums.set(task.folderId!, {
      plannedHours: sum.plannedHours + task.plannedHours,
      allocatedHours: sum.allocatedHours + (allocated.get(task.id) ?? 0),
      loggedHours: sum.loggedHours + task.loggedHours,
      remainingHours: sum.remainingHours + task.remainingHours,
      taskCount: sum.taskCount + 1,
    });
  }
  return sums;
}

/** Cartelle del progetto con i totali (pianificate, assegnate, consuntivate) di tutti i task discendenti. */
export async function listFoldersWithTotals(db: Db, projectId: number) {
  const folders = await db.taskFolder.findMany({ where: { projectId }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] });
  const totals = rollupFolders(folders, await directHours(db, projectId));
  return folders.map((folder) => serializeFolder(folder, totals.get(folder.id)));
}

export async function serializeFolderWithTotals(db: Db, folder: TaskFolder) {
  const list = await listFoldersWithTotals(db, folder.projectId);
  return list.find((item) => item.id === folder.id) ?? serializeFolder(folder);
}

export async function nextFolderSortOrder(db: Db, projectId: number, parentId: number | null): Promise<number> {
  const { _max } = await db.taskFolder.aggregate({ where: { projectId, parentId }, _max: { sortOrder: true } });
  return (_max.sortOrder ?? -1) + 1;
}

export interface Placement {
  revisionId: number | null;
  folderId: number | null;
}

/**
 * Collocazione risultante di un task (revisione + cartella) dal body e dallo stato attuale: indicando solo la cartella il
 * task ne prende la revisione; cambiando solo la revisione il task esce dalla cartella (va nella radice della revisione).
 */
export async function resolvePlacement(
  db: Db,
  body: { revision_id?: number | null; folder_id?: number | null },
  current?: Pick<Task, 'revisionId' | 'folderId'>,
): Promise<Placement> {
  let revisionId = body.revision_id !== undefined ? body.revision_id : (current?.revisionId ?? null);
  let folderId = body.folder_id !== undefined ? body.folder_id : (current?.folderId ?? null);
  if (body.folder_id != null && body.revision_id === undefined) {
    const folder = await db.taskFolder.findUnique({ where: { id: body.folder_id }, select: { revisionId: true } });
    if (folder) revisionId = folder.revisionId;
  } else if (body.folder_id === undefined && body.revision_id !== undefined && revisionId !== (current?.revisionId ?? null)) {
    folderId = null;
  }
  return { revisionId, folderId };
}

/** Validazione del padre/revisione di una cartella; restituisce la revisione risultante. */
export async function resolveFolderParent(
  db: Db,
  projectId: number,
  parentId: number | null,
  revisionId: number | null | undefined,
  currentRevisionId: number | null,
): Promise<number | null> {
  let revision = revisionId !== undefined ? revisionId : currentRevisionId;
  if (parentId !== null) {
    const parent = await db.taskFolder.findUnique({ where: { id: parentId } });
    if (!parent || parent.projectId !== projectId) {
      throw unprocessable('parent_id must reference a folder of the same project', 'INVALID_FOLDER');
    }
    if (revisionId !== undefined && revisionId !== parent.revisionId) {
      throw unprocessable('A subfolder must belong to the same revision as its parent folder', 'INVALID_FOLDER');
    }
    revision = parent.revisionId;
  }
  if (revision !== null) {
    const found = await db.projectRevision.findUnique({ where: { id: revision }, select: { projectId: true } });
    if (found?.projectId !== projectId) {
      throw unprocessable('revision_id must reference a revision of the same project', 'INVALID_REVISION');
    }
  }
  return revision;
}

/** Controlli di struttura nello spostamento di una cartella: niente cicli e profondità massima. */
export async function assertFolderMove(db: Db, folder: TaskFolder, parentId: number | null): Promise<void> {
  if (parentId === null) return;
  const all = await db.taskFolder.findMany({ where: { projectId: folder.projectId }, select: { id: true, parentId: true } });
  if (wouldCreateCycle(all, folder.id, parentId)) {
    throw unprocessable('A folder cannot be moved into itself or into one of its subfolders', 'FOLDER_CYCLE');
  }
  if (folderDepth(all, parentId) + subtreeHeight(all, folder.id) > MAX_FOLDER_DEPTH) {
    throw conflict(`Folders can be nested at most ${MAX_FOLDER_DEPTH} levels deep`, 'FOLDER_TOO_DEEP');
  }
}

export async function assertNewFolderDepth(db: Db, projectId: number, parentId: number | null): Promise<void> {
  if (parentId === null) return;
  const all = await db.taskFolder.findMany({ where: { projectId }, select: { id: true, parentId: true } });
  if (folderDepth(all, parentId) + 1 > MAX_FOLDER_DEPTH) {
    throw conflict(`Folders can be nested at most ${MAX_FOLDER_DEPTH} levels deep`, 'FOLDER_TOO_DEEP');
  }
}

/** Il cambio di revisione di una cartella si propaga a sottocartelle e task contenuti. */
export async function cascadeFolderRevision(
  tx: Prisma.TransactionClient,
  folder: TaskFolder,
  revisionId: number | null,
): Promise<void> {
  const all = await tx.taskFolder.findMany({ where: { projectId: folder.projectId }, select: { id: true, parentId: true } });
  const ids = [...subtreeIds(all, folder.id)];
  await tx.taskFolder.updateMany({ where: { id: { in: ids } }, data: { revisionId } });
  await tx.task.updateMany({ where: { folderId: { in: ids } }, data: { revisionId } });
}

/** Verifica che revisione e cartella indicate siano del progetto e coerenti tra loro (cartella e task: stessa revisione). */
export async function assertPlacement(db: Db, projectId: number, placement: Placement): Promise<void> {
  if (placement.revisionId !== null) {
    const revision = await db.projectRevision.findUnique({ where: { id: placement.revisionId }, select: { projectId: true } });
    if (revision?.projectId !== projectId) {
      throw unprocessable('revision_id must reference a revision of the same project', 'INVALID_REVISION');
    }
  }
  if (placement.folderId !== null) {
    const folder = await db.taskFolder.findUnique({ where: { id: placement.folderId }, select: { projectId: true, revisionId: true } });
    if (folder?.projectId !== projectId || folder.revisionId !== placement.revisionId) {
      throw unprocessable('folder_id must reference a folder of the same project and revision', 'INVALID_FOLDER');
    }
  }
}

/**
 * Sposta un task nel contenitore indicato (revisione + cartella) e lo mette prima di `beforeTaskId` (null/undefined = in
 * fondo); rinumera `sort_order` dei fratelli del contenitore (0..n-1). Le ore e gli slot non cambiano.
 */
export async function placeTask(
  tx: Prisma.TransactionClient,
  task: Pick<Task, 'id' | 'projectId'>,
  placement: Placement,
  beforeTaskId?: number | null,
): Promise<Task> {
  const siblings = await tx.task.findMany({
    where: { projectId: task.projectId, revisionId: placement.revisionId, folderId: placement.folderId, id: { not: task.id } },
    orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    select: { id: true, sortOrder: true },
  });
  if (beforeTaskId != null && !siblings.some((sibling) => sibling.id === beforeTaskId)) {
    throw unprocessable('before_task_id must be a task of the destination revision/folder', 'INVALID_TASK_ORDER');
  }
  const order = placeBefore(
    siblings.map((sibling) => sibling.id),
    task.id,
    beforeTaskId,
  );
  const current = new Map(siblings.map((sibling) => [sibling.id, sibling.sortOrder]));
  for (const [position, id] of order.entries()) {
    if (id === task.id || current.get(id) === position) continue;
    await tx.task.update({ where: { id }, data: { sortOrder: position } });
  }
  return tx.task.update({
    where: { id: task.id },
    data: { revisionId: placement.revisionId, folderId: placement.folderId, sortOrder: order.indexOf(task.id) },
  });
}

/** Mette la cartella prima di `beforeFolderId` (null = in fondo) tra le cartelle con lo stesso padre; rinumera i fratelli. */
export async function placeFolder(
  tx: Prisma.TransactionClient,
  folder: Pick<TaskFolder, 'id' | 'projectId' | 'parentId' | 'revisionId'>,
  beforeFolderId: number | null,
): Promise<void> {
  const siblings = await tx.taskFolder.findMany({
    where: { projectId: folder.projectId, parentId: folder.parentId, revisionId: folder.revisionId, id: { not: folder.id } },
    orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    select: { id: true },
  });
  if (beforeFolderId !== null && !siblings.some((sibling) => sibling.id === beforeFolderId)) {
    throw unprocessable('before_folder_id must be a folder with the same parent', 'INVALID_FOLDER_ORDER');
  }
  const order = placeBefore(
    siblings.map((sibling) => sibling.id),
    folder.id,
    beforeFolderId,
  );
  for (const [position, id] of order.entries()) await tx.taskFolder.update({ where: { id }, data: { sortOrder: position } });
}