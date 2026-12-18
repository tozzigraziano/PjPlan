// Regole condivise di progetti e task: blocco progetto chiuso, stati del task, ricalcolo avanzamento.
import type { LocationType, Prisma, Project, Task } from '@prisma/client';
import { conflict, notFound, unprocessable } from '../lib/errors';
import { CLOSED_TASK_STATUSES, computeProgress, round2 } from '../lib/progress';
import { EMPTY_PROJECT_HOURS, serializeTask, type ProjectHours } from '../lib/serializers';
import { timeToMinutes } from '../lib/dates';
import type { Db } from './calendar';
import { loadTaskLinkIds, taskLinkIds } from './taskLinks';

export type TaskWithProject = Task & { project: Pick<Project, 'id' | 'status' | 'clientId'> };

export function assertProjectOpen(project: Pick<Project, 'status'>): void {
  if (project.status === 'closed') {
    throw conflict('The project is closed: reopen it before making changes', 'PROJECT_CLOSED');
  }
}

export async function findProject(db: Db, projectId: number): Promise<Project> {
  const project = await db.project.findUnique({ where: { id: projectId } });
  if (!project) throw notFound('Project not found');
  return project;
}

export async function findOpenProject(db: Db, projectId: number): Promise<Project> {
  const project = await findProject(db, projectId);
  assertProjectOpen(project);
  return project;
}

export async function findTask(db: Db, taskId: number): Promise<TaskWithProject> {
  const task = await db.task.findUnique({
    where: { id: taskId },
    include: { project: { select: { id: true, status: true, clientId: true } } },
  });
  if (!task) throw notFound('Task not found');
  return task;
}

/** Stati completed/cancelled: il task non accetta nuove ore consuntivate né nuove/modificate assegnazioni. */
export function assertTaskAcceptsWork(task: Pick<Task, 'status'>): void {
  if (CLOSED_TASK_STATUSES.includes(task.status)) {
    throw conflict(`The task is ${task.status}: reopen it before changing hours or assignments`, 'TASK_NOT_EDITABLE');
  }
}

/** Serializza le modifiche concorrenti dello stesso task (ricalcoli di ore dentro una transazione). */
export async function lockTask(tx: Prisma.TransactionClient, taskId: number): Promise<void> {
  await tx.$queryRaw`SELECT id FROM tasks WHERE id = ${taskId} FOR UPDATE`;
}

export async function allocatedHoursByTask(db: Db, taskIds: number[]): Promise<Map<number, number>> {
  if (taskIds.length === 0) return new Map();
  const rows = await db.allocationSlot.groupBy({
    by: ['taskId'],
    where: { taskId: { in: taskIds } },
    _sum: { allocatedHours: true },
  });
  return new Map(rows.map((row) => [row.taskId, row._sum.allocatedHours ?? 0]));
}

export async function serializeTaskWithAllocation(db: Db, task: Task) {
  const allocated = await allocatedHoursByTask(db, [task.id]);
  return serializeTask(task, allocated.get(task.id) ?? 0, await taskLinkIds(db, task.id));
}

export async function serializeTasks(db: Db, tasks: Task[]) {
  const ids = tasks.map((task) => task.id);
  const [allocated, links] = await Promise.all([allocatedHoursByTask(db, ids), loadTaskLinkIds(db, ids)]);
  return tasks.map((task) => serializeTask(task, allocated.get(task.id) ?? 0, links.get(task.id)));
}

/**
 * Ricalcola e salva logged_hours (somma dei time_logs), remaining_hours e completion_pct.
 * Da chiamare dentro una transazione dopo lockTask.
 */
export async function recalcTaskProgress(tx: Prisma.TransactionClient, taskId: number): Promise<Task> {
  const task = await tx.task.findUniqueOrThrow({ where: { id: taskId } });
  const { _sum } = await tx.timeLog.aggregate({ where: { taskId }, _sum: { hours: true } });
  const loggedHours = round2(_sum.hours ?? 0);
  const progress = computeProgress(task.plannedHours, loggedHours, task.status);
  return tx.task.update({
    where: { id: taskId },
    data: { loggedHours, remainingHours: progress.remaining_hours, completionPct: progress.completion_pct },
  });
}

/**
 * Ore e date del progetto calcolate (nessuna colonna planned_hours su projects; date = prima data di inizio dei task e
 * delle milestone, ultima scadenza dei task e data delle milestone, ignorando i null).
 */
export async function projectHoursByProject(db: Db, projectIds: number[]): Promise<Map<number, ProjectHours>> {
  if (projectIds.length === 0) return new Map();
  const where = { projectId: { in: projectIds } };
  const [rows, taskDates, milestoneDates] = await Promise.all([
    db.task.groupBy({
      by: ['projectId'],
      where,
      _sum: { plannedHours: true, loggedHours: true, remainingHours: true },
    }),
    db.task.groupBy({ by: ['projectId'], where, _min: { startDate: true }, _max: { dueDate: true } }),
    db.milestone.groupBy({ by: ['projectId'], where, _min: { date: true }, _max: { date: true } }),
  ]);
  const hours = new Map(rows.map((row) => [row.projectId, row._sum]));
  const tasks = new Map(taskDates.map((row) => [row.projectId, row]));
  const milestones = new Map(milestoneDates.map((row) => [row.projectId, row]));
  return new Map(
    projectIds.map((projectId) => {
      const sum = hours.get(projectId);
      const start = [tasks.get(projectId)?._min.startDate, milestones.get(projectId)?._min.date];
      const end = [tasks.get(projectId)?._max.dueDate, milestones.get(projectId)?._max.date];
      return [
        projectId,
        {
          plannedHours: sum?.plannedHours ?? 0,
          loggedHours: sum?.loggedHours ?? 0,
          remainingHours: sum?.remainingHours ?? 0,
          startDate: extremeDate(start, 'min'),
          endDate: extremeDate(end, 'max'),
        },
      ];
    }),
  );
}

function extremeDate(values: (Date | null | undefined)[], kind: 'min' | 'max'): Date | null {
  const dates = values.filter((value): value is Date => value instanceof Date);
  if (dates.length === 0) return null;
  return new Date(Math[kind](...dates.map((date) => date.getTime())));
}

export async function projectHours(db: Db, projectId: number): Promise<ProjectHours> {
  return (await projectHoursByProject(db, [projectId])).get(projectId) ?? EMPTY_PROJECT_HOURS;
}

export interface TaskRefs {
  revisionId: number | null;
  folderId?: number | null;
  taskOwnerId: number | null;
  startDate: Date | null;
  dueDate: Date | null;
  timeSlotStart: Date | null;
  timeSlotEnd: Date | null;
  locationType: LocationType;
  addressId: number | null;
  plantId: number | null;
  linkedMilestoneId: number | null;
}

/**
 * Validazione dello stato risultante di un task (creazione o modifica):
 * date e fascia oraria coerenti, riferimenti dello stesso progetto e regole sul luogo di esecuzione:
 * - cliente: address_id (opzionale) deve appartenere al cliente del progetto; plant_id (opzionale) deve
 *   essere una sede di tipo "cliente" dello stesso cliente;
 * - sede: niente address_id; plant_id (opzionale) deve essere una sede di tipo "sede_aziendale";
 * - remoto: niente address_id né plant_id.
 */
export async function validateTaskRefs(
  db: Db,
  project: Pick<Project, 'id' | 'clientId'>,
  refs: TaskRefs,
  taskId?: number,
): Promise<void> {
  if (refs.startDate && refs.dueDate && refs.startDate > refs.dueDate) {
    throw unprocessable('start_date must be on or before due_date', 'INVALID_DATE_RANGE');
  }
  if (refs.timeSlotStart && refs.timeSlotEnd && timeToMinutes(refs.timeSlotStart) >= timeToMinutes(refs.timeSlotEnd)) {
    throw unprocessable('time_slot_start must be before time_slot_end', 'INVALID_TIME_RANGE');
  }
  if (refs.revisionId !== null) {
    const revision = await db.projectRevision.findUnique({ where: { id: refs.revisionId }, select: { projectId: true } });
    if (revision?.projectId !== project.id) {
      throw unprocessable('revision_id must reference a revision of the same project', 'INVALID_REVISION');
    }
  }
  if (refs.folderId != null) {
    const folder = await db.taskFolder.findUnique({
      where: { id: refs.folderId },
      select: { projectId: true, revisionId: true },
    });
    if (folder?.projectId !== project.id) {
      throw unprocessable('folder_id must reference a folder of the same project', 'INVALID_FOLDER');
    }
    if (folder.revisionId !== refs.revisionId) {
      throw unprocessable('The folder belongs to a different revision than the task', 'INVALID_FOLDER');
    }
  }
  if (refs.taskOwnerId !== null) {
    const owner = await db.user.findUnique({ where: { id: refs.taskOwnerId }, select: { id: true } });
    if (!owner) throw unprocessable('task_owner_id does not reference an existing user', 'INVALID_USER');
  }
  if (refs.linkedMilestoneId !== null) {
    const milestone = await db.milestone.findUnique({
      where: { id: refs.linkedMilestoneId },
      select: { projectId: true },
    });
    if (milestone?.projectId !== project.id) {
      throw unprocessable('linked_milestone_id must reference a milestone of the same project', 'INVALID_MILESTONE');
    }
  }

  if (refs.locationType === 'remoto' && (refs.addressId !== null || refs.plantId !== null)) {
    throw unprocessable('Remote tasks cannot reference an address or a plant', 'INVALID_LOCATION');
  }
  if (refs.locationType === 'sede' && refs.addressId !== null) {
    throw unprocessable('address_id is allowed only for tasks at the client site', 'INVALID_LOCATION');
  }
  if (refs.addressId !== null) {
    const address = await db.clientAddress.findUnique({ where: { id: refs.addressId }, select: { clientId: true } });
    if (!address) throw unprocessable('address_id does not reference an existing address', 'INVALID_ADDRESS');
    if (project.clientId === null || address.clientId !== project.clientId) {
      throw unprocessable("address_id must belong to the project's client", 'ADDRESS_NOT_OF_PROJECT_CLIENT');
    }
  }
  if (refs.plantId !== null) {
    const plant = await db.plant.findUnique({ where: { id: refs.plantId }, select: { type: true, clientId: true } });
    if (!plant) throw unprocessable('plant_id does not reference an existing plant', 'INVALID_PLANT');
    const valid =
      refs.locationType === 'sede'
        ? plant.type === 'sede_aziendale'
        : plant.type === 'cliente' && project.clientId !== null && plant.clientId === project.clientId;
    if (!valid) {
      throw unprocessable(
        refs.locationType === 'sede'
          ? 'plant_id must reference a company site (sede_aziendale)'
          : "plant_id must reference a plant of the project's client",
        'INVALID_PLANT',
      );
    }
  }
}
