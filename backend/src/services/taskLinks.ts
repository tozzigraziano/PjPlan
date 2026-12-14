// Collegamenti tra task (tabella task_links): validazione, salvataggio, ricalcolo delle date e migrazione dei dati legacy.
import type { Prisma, PrismaClient, Task } from '@prisma/client';
import { toDbDate, toISODate } from '../lib/dates';
import { unprocessable } from '../lib/errors';
import { CLOSED_TASK_STATUSES } from '../lib/progress';
import { computeLinkedDates, dependentsClosure, findLinkCycle, type LinkEdge } from '../lib/taskLinks';
import type { Db } from './calendar';

export interface TaskLinkIds {
  start: number[];
  end: number[];
}

export const EMPTY_TASK_LINKS: TaskLinkIds = { start: [], end: [] };

export async function loadTaskLinkIds(db: Db, taskIds: number[]): Promise<Map<number, TaskLinkIds>> {
  const result = new Map<number, TaskLinkIds>();
  if (taskIds.length === 0) return result;
  const rows = await db.taskLink.findMany({
    where: { taskId: { in: taskIds } },
    orderBy: [{ linkedTaskId: 'asc' }],
    select: { taskId: true, linkedTaskId: true, kind: true },
  });
  for (const row of rows) {
    const entry = result.get(row.taskId) ?? { start: [], end: [] };
    entry[row.kind].push(row.linkedTaskId);
    result.set(row.taskId, entry);
  }
  return result;
}

export async function taskLinkIds(db: Db, taskId: number): Promise<TaskLinkIds> {
  return (await loadTaskLinkIds(db, [taskId])).get(taskId) ?? EMPTY_TASK_LINKS;
}

const projectEdges = async (db: Db, projectId: number): Promise<LinkEdge[]> =>
  (await db.taskLink.findMany({ where: { task: { projectId } }, select: { taskId: true, linkedTaskId: true, kind: true } })).map(
    (row) => ({ taskId: row.taskId, linkedTaskId: row.linkedTaskId, kind: row.kind }),
  );

/**
 * Sostituisce i collegamenti del task. Regole: task esistenti dello stesso progetto, mai il task stesso
 * (422 INVALID_TASK_LINK), nessun ciclo di precedenza (422 TASK_LINK_CYCLE). `undefined` lascia invariato.
 */
export async function replaceTaskLinks(
  tx: Prisma.TransactionClient,
  task: Pick<Task, 'id' | 'projectId'>,
  input: { start?: number[]; end?: number[] },
): Promise<void> {
  if (input.start === undefined && input.end === undefined) return;
  const current = await taskLinkIds(tx, task.id);
  const next: TaskLinkIds = {
    start: [...new Set(input.start ?? current.start)],
    end: [...new Set(input.end ?? current.end)],
  };

  const wanted = [...new Set([...next.start, ...next.end])];
  if (wanted.includes(task.id)) {
    throw unprocessable('A task cannot be linked to itself', 'INVALID_TASK_LINK');
  }
  if (wanted.length > 0) {
    const found = await tx.task.findMany({ where: { id: { in: wanted }, projectId: task.projectId }, select: { id: true } });
    if (found.length !== wanted.length) {
      throw unprocessable('Linked tasks must exist and belong to the same project', 'INVALID_TASK_LINK');
    }
  }

  const others = (await projectEdges(tx, task.projectId)).filter((edge) => edge.taskId !== task.id);
  const edges: LinkEdge[] = [
    ...others,
    ...next.start.map((linkedTaskId): LinkEdge => ({ taskId: task.id, linkedTaskId, kind: 'start' })),
    ...next.end.map((linkedTaskId): LinkEdge => ({ taskId: task.id, linkedTaskId, kind: 'end' })),
  ];
  if (findLinkCycle(edges)) {
    throw unprocessable('The links would create a dependency cycle between tasks', 'TASK_LINK_CYCLE');
  }

  await tx.taskLink.deleteMany({ where: { taskId: task.id } });
  await tx.taskLink.createMany({
    data: [
      ...next.start.map((linkedTaskId) => ({ taskId: task.id, linkedTaskId, kind: 'start' as const })),
      ...next.end.map((linkedTaskId) => ({ taskId: task.id, linkedTaskId, kind: 'end' as const })),
    ],
  });
}

export interface DateChangeResult {
  task_id: number;
  task_name: string;
  start_date: { from: string | null; to: string | null } | null;
  due_date: { from: string | null; to: string | null } | null;
}

export interface RecalculationResult {
  project_id: number;
  /** true se il progetto è chiuso: nessuna data è stata toccata. */
  skipped: boolean;
  reason?: 'PROJECT_CLOSED';
  changed: DateChangeResult[];
  /** Task con vincoli incompatibili, lasciati invariati. */
  conflicts: number[];
}

/**
 * Ricalcola le date dai collegamenti. `seeds`: i task modificati (si ricalcolano loro e tutti i task che ne
 * dipendono, anche indirettamente); `'all'`: tutti i task del progetto. Un progetto chiuso non viene toccato.
 * Da chiamare dentro la transazione che ha modificato i task.
 */
export async function recalculateDates(
  tx: Prisma.TransactionClient,
  projectId: number,
  seeds: number[] | 'all',
): Promise<RecalculationResult> {
  const project = await tx.project.findUnique({ where: { id: projectId }, select: { status: true } });
  if (project?.status === 'closed') {
    return { project_id: projectId, skipped: true, reason: 'PROJECT_CLOSED', changed: [], conflicts: [] };
  }
  const [tasks, edges] = await Promise.all([
    tx.task.findMany({
      where: { projectId },
      select: { id: true, name: true, startDate: true, dueDate: true, status: true },
      orderBy: { id: 'asc' },
    }),
    projectEdges(tx, projectId),
  ]);
  const scope = seeds === 'all' ? new Set(tasks.map((task) => task.id)) : dependentsClosure(edges, seeds);
  const { changes, conflicts } = computeLinkedDates(
    tasks.map((task) => ({
      id: task.id,
      startDate: task.startDate ? toISODate(task.startDate) : null,
      dueDate: task.dueDate ? toISODate(task.dueDate) : null,
      editable: !CLOSED_TASK_STATUSES.includes(task.status),
    })),
    edges,
    scope,
  );

  const byId = new Map(tasks.map((task) => [task.id, task]));
  const changed: DateChangeResult[] = [];
  for (const change of changes) {
    const before = byId.get(change.taskId)!;
    const oldStart = before.startDate ? toISODate(before.startDate) : null;
    const oldDue = before.dueDate ? toISODate(before.dueDate) : null;
    await tx.task.update({
      where: { id: change.taskId },
      data: {
        startDate: change.startDate ? toDbDate(change.startDate) : null,
        dueDate: change.dueDate ? toDbDate(change.dueDate) : null,
      },
    });
    changed.push({
      task_id: change.taskId,
      task_name: before.name,
      start_date: oldStart === change.startDate ? null : { from: oldStart, to: change.startDate },
      due_date: oldDue === change.dueDate ? null : { from: oldDue, to: change.dueDate },
    });
  }
  return { project_id: projectId, skipped: false, changed, conflicts };
}

/**
 * Migra i collegamenti legacy (colonne tasks.start_linked_to / end_linked_to) in task_links e azzera le colonne
 * (restano nello schema, deprecate). Idempotente: da eseguire all'avvio (seed / dev:stack). Ignora i legacy
 * che violerebbero le regole (altro progetto, stesso task). Restituisce il numero di collegamenti creati.
 */
export async function migrateLegacyTaskLinks(prisma: PrismaClient): Promise<number> {
  const legacy = await prisma.task.findMany({
    where: { OR: [{ startLinkedTo: { not: null } }, { endLinkedTo: { not: null } }] },
    select: { id: true, projectId: true, startLinkedTo: true, endLinkedTo: true },
  });
  if (legacy.length === 0) return 0;
  const projectOf = new Map(
    (await prisma.task.findMany({ select: { id: true, projectId: true } })).map((task) => [task.id, task.projectId]),
  );
  const data: { taskId: number; linkedTaskId: number; kind: 'start' | 'end' }[] = [];
  for (const task of legacy) {
    for (const [kind, linkedTaskId] of [
      ['start', task.startLinkedTo],
      ['end', task.endLinkedTo],
    ] as const) {
      if (linkedTaskId !== null && linkedTaskId !== task.id && projectOf.get(linkedTaskId) === task.projectId) {
        data.push({ taskId: task.id, linkedTaskId, kind });
      }
    }
  }
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.taskLink.createMany({ data, skipDuplicates: true });
    await tx.task.updateMany({
      where: { id: { in: legacy.map((task) => task.id) } },
      data: { startLinkedTo: null, endLinkedTo: null },
    });
    return count;
  });
}
