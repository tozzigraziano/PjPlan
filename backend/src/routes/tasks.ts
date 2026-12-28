import { Router, type Request, type Response } from 'express';
import { LocationType, TaskStatus, type Prisma, type Task } from '@prisma/client';
import { z } from 'zod';
import type { AppDeps } from '../deps';
import { toDbDate, toDbTime, toISODate } from '../lib/dates';
import { SECTION } from '../lib/permissions';
import { computeProgress } from '../lib/progress';
import { sendOk } from '../lib/response';
import {
  dateSchema,
  hoursSchema,
  idParamSchema,
  idSchema,
  markdownSchema,
  nameSchema,
  orderSchema,
  paramIdSchema,
  sortOrderSchema,
  textSchema,
  timeSchema,
} from '../lib/validate';
import { createAuthMiddleware } from '../middleware/auth';
import type { Db } from '../services/calendar';
import { removeStoredFiles, storedPathsOf } from '../services/attachmentStorage';
import { assertPlacement, placeTask, resolvePlacement, type Placement } from '../services/folders';
import { recalculateDates, replaceTaskLinks, taskLinkIds } from '../services/taskLinks';
import {
  assertProjectOpen,
  findOpenProject,
  findProject,
  findTask,
  lockTask,
  serializeTaskWithAllocation,
  serializeTasks,
  validateTaskRefs,
  type TaskRefs,
} from '../services/tasks';

const nullableId = idSchema.nullable().optional();

// logged_hours, remaining_hours e completion_pct non sono scrivibili: derivano dai time_logs
const taskFields = {
  revision_id: nullableId,
  folder_id: nullableId,
  task_owner_id: nullableId,
  name: nameSchema,
  description: markdownSchema.optional(),
  start_date: dateSchema.nullable().optional(),
  due_date: dateSchema.nullable().optional(),
  time_slot_start: timeSchema.nullable().optional(),
  time_slot_end: timeSchema.nullable().optional(),
  planned_hours: hoursSchema.optional(),
  status: z.enum(TaskStatus).optional(),
  location_type: z.enum(LocationType).optional(),
  address_id: nullableId,
  plant_id: nullableId,
  flexible_date: z.boolean().optional(),
  saturday_work: z.boolean().optional(),
  sunday_work: z.boolean().optional(),
  holiday_work: z.boolean().optional(),
  annotation: textSchema(10_000).optional(),
  notes: markdownSchema.optional(),
  linked_milestone_id: nullableId,
  start_linked_to_ids: z.array(idSchema).max(200).optional(),
  end_linked_to_ids: z.array(idSchema).max(200).optional(),
  sort_order: sortOrderSchema.optional(),
};
const createTaskSchema = z.strictObject(taskFields);
const updateTaskSchema = z.strictObject({ ...taskFields, name: nameSchema.optional() });
type TaskBody = z.infer<typeof updateTaskSchema>;

const copyTaskSchema = z.strictObject({
  name: nameSchema.optional(),
  // Destinazione della copia (Incolla, feedback 39): senza indicazioni il task è duplicato nel suo progetto/cartella
  project_id: idSchema.optional(),
  revision_id: nullableId,
  folder_id: nullableId,
});

const moveTaskSchema = z.strictObject({ revision_id: nullableId, folder_id: nullableId, before_task_id: nullableId });

const listQuerySchema = z.object({
  revision_id: paramIdSchema.optional(),
  status: z.enum(TaskStatus).optional(),
  task_owner_id: paramIdSchema.optional(),
});

const projectParamsSchema = z.object({ projectId: paramIdSchema });

const merge = <T, U>(value: T | null | undefined, convert: (v: T) => U, current: U | null): U | null =>
  value === undefined ? current : value === null ? null : convert(value);
const same = <T>(v: T): T => v;

/**
 * Salva i collegamenti indicati nel body e, se cambiano collegamenti o date, ricalcola le date del task e dei
 * task che ne dipendono (stessa transazione). Restituisce il task aggiornato.
 */
async function applyLinks(
  tx: Prisma.TransactionClient,
  env: AppDeps['env'],
  task: Task,
  body: TaskBody,
  changed: { start: boolean; due: boolean; pin?: boolean } = { start: body.start_date !== undefined, due: body.due_date !== undefined },
): Promise<Task> {
  const linksGiven = body.start_linked_to_ids !== undefined || body.end_linked_to_ids !== undefined;
  await replaceTaskLinks(tx, task, { start: body.start_linked_to_ids, end: body.end_linked_to_ids });
  const hoursChanged = body.planned_hours !== undefined || body.location_type !== undefined;
  if (!linksGiven && !hoursChanged && !changed.start && !changed.due) return task;
  // Una data appena modificata a mano (PUT) non viene sovrascritta dal calcolo; una data svuotata invece si ricalcola
  const pin = {
    taskId: task.id,
    start: changed.pin === true && changed.start && task.startDate !== null,
    due: changed.pin === true && changed.due && task.dueDate !== null,
  };
  await recalculateDates(tx, env, task.projectId, [task.id], pin);
  return tx.task.findUniqueOrThrow({ where: { id: task.id } });
}

/** Stato risultante dei riferimenti del task (valori del body sovrapposti a quelli attuali). */
function mergeRefs(body: TaskBody, current: Task | undefined, placement: Placement): TaskRefs {
  return {
    revisionId: placement.revisionId,
    folderId: placement.folderId,
    taskOwnerId: merge(body.task_owner_id, same, current?.taskOwnerId ?? null),
    startDate: merge(body.start_date, toDbDate, current?.startDate ?? null),
    dueDate: merge(body.due_date, toDbDate, current?.dueDate ?? null),
    timeSlotStart: merge(body.time_slot_start, toDbTime, current?.timeSlotStart ?? null),
    timeSlotEnd: merge(body.time_slot_end, toDbTime, current?.timeSlotEnd ?? null),
    locationType: body.location_type ?? current?.locationType ?? 'sede',
    addressId: merge(body.address_id, same, current?.addressId ?? null),
    plantId: merge(body.plant_id, same, current?.plantId ?? null),
    linkedMilestoneId: merge(body.linked_milestone_id, same, current?.linkedMilestoneId ?? null),
  };
}

export async function nextTaskSortOrder(db: Db, projectId: number): Promise<number> {
  const { _max } = await db.task.aggregate({ where: { projectId }, _max: { sortOrder: true } });
  return (_max.sortOrder ?? -1) + 1;
}

/** Tutti i campi del task (tranne id/timestamp) come input di creazione: usato per la copia. */
function copyData(task: Task, name: string, sortOrder: number, target: CopyTarget): Prisma.TaskUncheckedCreateInput {
  const progress = computeProgress(task.plannedHours, 0, 'open');
  return {
    projectId: target.projectId,
    revisionId: target.revisionId,
    folderId: target.folderId,
    taskOwnerId: task.taskOwnerId,
    name,
    description: task.description,
    startDate: task.startDate,
    dueDate: task.dueDate,
    timeSlotStart: task.timeSlotStart,
    timeSlotEnd: task.timeSlotEnd,
    plannedHours: task.plannedHours,
    loggedHours: 0,
    remainingHours: progress.remaining_hours,
    completionPct: progress.completion_pct,
    status: 'open',
    locationType: task.locationType,
    addressId: target.addressId,
    plantId: target.plantId,
    flexibleDate: task.flexibleDate,
    saturdayWork: task.saturdayWork,
    sundayWork: task.sundayWork,
    holidayWork: task.holidayWork,
    annotation: task.annotation,
    notes: task.notes,
    linkedMilestoneId: target.linkedMilestoneId,
    sortOrder,
  };
}

interface CopyTarget {
  projectId: number;
  revisionId: number | null;
  folderId: number | null;
  addressId: number | null;
  plantId: number | null;
  linkedMilestoneId: number | null;
}

/**
 * Riferimenti del task copiato in un altro progetto: milestone e collegamenti sono del progetto di origine (azzerati);
 * indirizzo e sede del cliente restano solo se il cliente del progetto di destinazione è lo stesso; le sedi aziendali
 * non dipendono dal cliente.
 */
async function foreignProjectRefs(
  tx: Prisma.TransactionClient,
  task: Task,
  sourceClientId: number | null,
  targetClientId: number | null,
): Promise<Pick<CopyTarget, 'addressId' | 'plantId' | 'linkedMilestoneId'>> {
  const sameClient = sourceClientId !== null && sourceClientId === targetClientId;
  const plant = task.plantId === null ? null : await tx.plant.findUnique({ where: { id: task.plantId }, select: { type: true } });
  return {
    addressId: sameClient ? task.addressId : null,
    plantId: sameClient || plant?.type === 'sede_aziendale' ? task.plantId : null,
    linkedMilestoneId: null,
  };
}

/** GET/POST /projects/:projectId/tasks */
export function createProjectTasksRouter(deps: AppDeps): Router {
  const { prisma } = deps;
  const router = Router({ mergeParams: true });
  const { authenticate, requirePermission } = createAuthMiddleware(deps);

  router.use(authenticate);

  router.get('/', requirePermission(SECTION.tasks, 'read'), async (req: Request, res: Response) => {
    const { projectId } = projectParamsSchema.parse(req.params);
    const query = listQuerySchema.parse(req.query);
    await findProject(prisma, projectId);
    const tasks = await prisma.task.findMany({
      where: { projectId, revisionId: query.revision_id, status: query.status, taskOwnerId: query.task_owner_id },
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    });
    sendOk(res, await serializeTasks(prisma, tasks));
  });

  router.post('/', requirePermission(SECTION.tasks, 'create'), async (req: Request, res: Response) => {
    const { projectId } = projectParamsSchema.parse(req.params);
    const body = createTaskSchema.parse(req.body);
    const task = await prisma.$transaction(async (tx) => {
      const project = await findOpenProject(tx, projectId);
      const refs = mergeRefs(body, undefined, await resolvePlacement(tx, body));
      await validateTaskRefs(tx, project, refs);
      const plannedHours = body.planned_hours ?? 0;
      const status = body.status ?? 'open';
      const progress = computeProgress(plannedHours, 0, status);
      const created = await tx.task.create({
        data: {
          ...refs,
          projectId,
          name: body.name,
          description: body.description ?? null,
          plannedHours,
          loggedHours: 0,
          remainingHours: progress.remaining_hours,
          completionPct: progress.completion_pct,
          status,
          flexibleDate: body.flexible_date ?? false,
          saturdayWork: body.saturday_work ?? false,
          sundayWork: body.sunday_work ?? false,
          holidayWork: body.holiday_work ?? false,
          annotation: body.annotation ?? null,
          notes: body.notes ?? null,
          sortOrder: body.sort_order ?? (await nextTaskSortOrder(tx, projectId)),
        },
      });
      return applyLinks(tx, deps.env, created, body);
    });
    sendOk(res, await serializeTaskWithAllocation(prisma, task), 201);
  });

  return router;
}

/** GET/PUT/DELETE /tasks/:id, POST /tasks/:id/copy, PUT /tasks/:id/order */
export function createTasksRouter(deps: AppDeps): Router {
  const { prisma } = deps;
  const router = Router();
  const { authenticate, requirePermission } = createAuthMiddleware(deps);

  router.use(authenticate);

  router.get('/:id', requirePermission(SECTION.tasks, 'read'), async (req: Request, res: Response) => {
    const { id } = idParamSchema.parse(req.params);
    const task = await findTask(prisma, id);
    sendOk(res, await serializeTaskWithAllocation(prisma, task));
  });

  // Cambiando planned_hours o status si ricalcolano subito remaining_hours e completion_pct
  router.put('/:id', requirePermission(SECTION.tasks, 'update'), async (req: Request, res: Response) => {
    const { id } = idParamSchema.parse(req.params);
    const body = updateTaskSchema.parse(req.body);
    const task = await prisma.$transaction(async (tx) => {
      await lockTask(tx, id);
      const current = await findTask(tx, id);
      assertProjectOpen(current.project);
      const refs = mergeRefs(body, current, await resolvePlacement(tx, body, current));
      await validateTaskRefs(tx, current.project, refs);
      const plannedHours = body.planned_hours ?? current.plannedHours;
      const status = body.status ?? current.status;
      const progress = computeProgress(plannedHours, current.loggedHours, status);
      // Solo le date cambiate davvero contano come modifica manuale (il modulo le rinvia sempre tutte)
      const dateChanged = (given: string | null | undefined, stored: Date | null): boolean =>
        given !== undefined && given !== (stored ? toISODate(stored) : null);
      const manual = { start: dateChanged(body.start_date, current.startDate), due: dateChanged(body.due_date, current.dueDate), pin: true };
      const updated = await tx.task.update({
        where: { id },
        data: {
          ...refs,
          ...(manual.start ? { startDateAuto: false } : {}),
          ...(manual.due ? { dueDateAuto: false } : {}),
          name: body.name,
          description: body.description,
          plannedHours,
          remainingHours: progress.remaining_hours,
          completionPct: progress.completion_pct,
          status,
          flexibleDate: body.flexible_date,
          saturdayWork: body.saturday_work,
          sundayWork: body.sunday_work,
          holidayWork: body.holiday_work,
          annotation: body.annotation,
          notes: body.notes,
          sortOrder: body.sort_order,
        },
      });
      return applyLinks(tx, deps.env, updated, body, manual);
    });
    sendOk(res, await serializeTaskWithAllocation(prisma, task));
  });

  // Slot e time_logs del task sono eliminati in cascata
  router.delete('/:id', requirePermission(SECTION.tasks, 'delete'), async (req: Request, res: Response) => {
    const { id } = idParamSchema.parse(req.params);
    const storedFiles = await prisma.$transaction(async (tx) => {
      await lockTask(tx, id);
      const current = await findTask(tx, id);
      assertProjectOpen(current.project);
      const files = await storedPathsOf(tx, { taskId: id });
      await tx.task.delete({ where: { id } });
      return files;
    });
    // Gli allegati del task sono eliminati in cascata: anche i loro file conservati vanno rimossi
    await removeStoredFiles(storedFiles);
    sendOk(res, { deleted: true });
  });

  // Duplicazione esplicita di un task (stessi dati, nessuno slot né ore consuntivate): non serve a spezzare il lavoro.
  // Con project_id/revision_id/folder_id la copia va in un'altra destinazione (anche un altro progetto aperto): i
  // collegamenti tra task e la milestone restano solo nello stesso progetto, l'indirizzo cliente solo con lo stesso cliente.
  router.post('/:id/copy', requirePermission(SECTION.tasks, 'create'), async (req: Request, res: Response) => {
    const { id } = idParamSchema.parse(req.params);
    const body = copyTaskSchema.parse(req.body ?? {});
    const copy = await prisma.$transaction(async (tx) => {
      const source = await findTask(tx, id);
      const target = await findOpenProject(tx, body.project_id ?? source.projectId);
      const sameProject = target.id === source.projectId;
      const placement = await resolvePlacement(tx, body, sameProject ? source : undefined);
      const refs = sameProject
        ? { addressId: source.addressId, plantId: source.plantId, linkedMilestoneId: source.linkedMilestoneId }
        : await foreignProjectRefs(tx, source, source.project.clientId, target.clientId);
      const data = copyData(source, body.name ?? source.name, await nextTaskSortOrder(tx, target.id), {
        projectId: target.id,
        ...placement,
        ...refs,
      });
      await validateTaskRefs(tx, target, {
        ...placement,
        taskOwnerId: source.taskOwnerId,
        startDate: source.startDate,
        dueDate: source.dueDate,
        timeSlotStart: source.timeSlotStart,
        timeSlotEnd: source.timeSlotEnd,
        locationType: source.locationType,
        addressId: refs.addressId,
        plantId: refs.plantId,
        linkedMilestoneId: refs.linkedMilestoneId,
      });
      const created = await tx.task.create({ data });
      if (sameProject) await replaceTaskLinks(tx, created, await taskLinkIds(tx, source.id));
      return created;
    });
    sendOk(res, await serializeTaskWithAllocation(prisma, copy), 201);
  });

  // Riordino/spostamento per trascinamento (feedback 50): revisione e cartella di destinazione (se omesse restano quelle
  // attuali; indicando solo la cartella il task ne prende la revisione, solo la revisione lo porta nella sua radice) e
  // posizione (before_task_id: prima di quel task del contenitore; null/omesso = in fondo). Rinumera i fratelli.
  router.put('/:id/move', requirePermission(SECTION.tasks, 'update'), async (req: Request, res: Response) => {
    const { id } = idParamSchema.parse(req.params);
    const body = moveTaskSchema.parse(req.body ?? {});
    const moved = await prisma.$transaction(async (tx) => {
      await lockTask(tx, id);
      const current = await findTask(tx, id);
      assertProjectOpen(current.project);
      const placement = await resolvePlacement(tx, body, current);
      await assertPlacement(tx, current.projectId, placement);
      return placeTask(tx, current, placement, body.before_task_id);
    });
    sendOk(res, await serializeTaskWithAllocation(prisma, moved));
  });

  router.put('/:id/order', requirePermission(SECTION.tasks, 'update'), async (req: Request, res: Response) => {
    const { id } = idParamSchema.parse(req.params);
    const { sort_order } = orderSchema.parse(req.body);
    const task = await prisma.$transaction(async (tx) => {
      const current = await findTask(tx, id);
      assertProjectOpen(current.project);
      return tx.task.update({ where: { id }, data: { sortOrder: sort_order } });
    });
    sendOk(res, await serializeTaskWithAllocation(prisma, task));
  });

  return router;
}
