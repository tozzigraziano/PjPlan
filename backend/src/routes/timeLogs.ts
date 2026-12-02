import { Router, type Request, type Response } from 'express';
import type { Notification, Prisma, Task, TimeLog } from '@prisma/client';
import { z } from 'zod';
import type { AppDeps } from '../deps';
import { toDbDate } from '../lib/dates';
import { notFound, unprocessable } from '../lib/errors';
import { SECTION } from '../lib/permissions';
import { sendOk } from '../lib/response';
import { assertResourceInScope, scopedResourceId } from '../lib/scope';
import { serializeTimeLog } from '../lib/serializers';
import { dateSchema, idSchema, paramIdSchema, textSchema } from '../lib/validate';
import { createAuthMiddleware } from '../middleware/auth';
import {
  assertProjectOpen,
  assertTaskAcceptsWork,
  findTask,
  lockTask,
  recalcTaskProgress,
  serializeTaskWithAllocation,
} from '../services/tasks';
import { isOverPlanned, overPlannedNotifications } from '../services/taskAlerts';

// Ore di una singola registrazione: > 0 e al massimo una giornata
const logHoursSchema = z.number().finite().gt(0).max(24);

const timeLogFields = {
  resource_id: idSchema,
  slot_id: idSchema.nullable().optional(),
  date: dateSchema,
  hours: logHoursSchema,
  notes: textSchema().optional(),
};
const createTimeLogSchema = z.strictObject({ ...timeLogFields, resource_id: idSchema.optional() });
const updateTimeLogSchema = z.strictObject({
  ...timeLogFields,
  resource_id: idSchema.optional(),
  date: dateSchema.optional(),
  hours: logHoursSchema.optional(),
});

const taskParamsSchema = z.object({ taskId: paramIdSchema });
const logParamsSchema = z.object({ taskId: paramIdSchema, logId: paramIdSchema });
const listQuerySchema = z.object({
  resource_id: paramIdSchema.optional(),
  from: dateSchema.optional(),
  to: dateSchema.optional(),
});

async function assertLogRefs(
  tx: Prisma.TransactionClient,
  taskId: number,
  resourceId: number,
  slotId: number | null,
): Promise<void> {
  const resource = await tx.resource.findUnique({ where: { id: resourceId }, select: { id: true } });
  if (!resource) throw unprocessable('resource_id does not reference an existing resource', 'INVALID_RESOURCE');
  if (slotId === null) return;
  const slot = await tx.allocationSlot.findUnique({ where: { id: slotId }, select: { taskId: true, resourceId: true } });
  if (slot?.taskId !== taskId) throw unprocessable('slot_id must reference a slot of the same task', 'INVALID_SLOT');
  if (slot.resourceId !== resourceId) {
    throw unprocessable('slot_id must reference a slot of the same resource', 'INVALID_SLOT');
  }
}

/**
 * GET/POST/PUT/DELETE /tasks/:taskId/time-logs
 * Ogni scrittura ricalcola nella stessa transazione logged_hours, remaining_hours e completion_pct del task.
 * Le ore oltre planned_hours non sono bloccate (il task espone over_planned / excess_hours).
 */
export function createTimeLogsRouter(deps: AppDeps): Router {
  const { prisma, notifier } = deps;
  const router = Router({ mergeParams: true });
  const { authenticate, requirePermission } = createAuthMiddleware(deps);

  router.use(authenticate);

  /** Se il consuntivo porta il task oltre planned_hours (prima non lo era) avvisa responsabile e project manager. */
  const overPlannedAlerts = async (
    tx: Prisma.TransactionClient,
    before: Task,
    after: Task,
    actorId: number,
  ): Promise<Notification[]> => {
    if (isOverPlanned(before) || !isOverPlanned(after)) return [];
    return notifier.create(tx, await overPlannedNotifications(tx, after, actorId));
  };

  const respond = async (res: Response, log: TimeLog, taskId: number, status = 200) => {
    const task = await findTask(prisma, taskId);
    sendOk(res, { time_log: serializeTimeLog(log), task: await serializeTaskWithAllocation(prisma, task) }, status);
  };

  router.get('/', requirePermission(SECTION.timeLogs, 'read'), async (req: Request, res: Response) => {
    const { taskId } = taskParamsSchema.parse(req.params);
    const query = listQuerySchema.parse(req.query);
    await findTask(prisma, taskId);
    const logs = await prisma.timeLog.findMany({
      where: {
        taskId,
        resourceId: scopedResourceId(req) ?? query.resource_id,
        date: { ...(query.from ? { gte: toDbDate(query.from) } : {}), ...(query.to ? { lte: toDbDate(query.to) } : {}) },
      },
      orderBy: [{ date: 'asc' }, { id: 'asc' }],
    });
    sendOk(res, logs.map(serializeTimeLog));
  });

  router.get('/:logId', requirePermission(SECTION.timeLogs, 'read'), async (req: Request, res: Response) => {
    const { taskId, logId } = logParamsSchema.parse(req.params);
    const log = await prisma.timeLog.findFirst({ where: { id: logId, taskId } });
    if (!log) throw notFound('Time log not found');
    assertResourceInScope(req, log.resourceId);
    sendOk(res, serializeTimeLog(log));
  });

  // Con data_scope 'own' resource_id è (di default) la risorsa collegata all'utente
  router.post('/', requirePermission(SECTION.timeLogs, 'create'), async (req: Request, res: Response) => {
    const { taskId } = taskParamsSchema.parse(req.params);
    const body = createTimeLogSchema.parse(req.body);
    const resourceId = body.resource_id ?? req.user!.resourceId;
    if (resourceId == null) {
      throw unprocessable('resource_id is required (the user is not linked to a resource)', 'RESOURCE_REQUIRED');
    }
    assertResourceInScope(req, resourceId);
    const { log, notifications } = await prisma.$transaction(async (tx) => {
      await lockTask(tx, taskId);
      const task = await findTask(tx, taskId);
      assertProjectOpen(task.project);
      assertTaskAcceptsWork(task);
      const slotId = body.slot_id ?? null;
      await assertLogRefs(tx, taskId, resourceId, slotId);
      const created = await tx.timeLog.create({
        data: {
          taskId,
          resourceId,
          slotId,
          date: toDbDate(body.date),
          hours: body.hours,
          notes: body.notes ?? null,
          createdBy: req.user!.id,
        },
      });
      const after = await recalcTaskProgress(tx, taskId);
      return { log: created, notifications: await overPlannedAlerts(tx, task, after, req.user!.id) };
    });
    notifier.publish(notifications);
    await respond(res, log, taskId, 201);
  });

  router.put('/:logId', requirePermission(SECTION.timeLogs, 'update'), async (req: Request, res: Response) => {
    const { taskId, logId } = logParamsSchema.parse(req.params);
    const body = updateTimeLogSchema.parse(req.body);
    const { log, notifications } = await prisma.$transaction(async (tx) => {
      await lockTask(tx, taskId);
      const task = await findTask(tx, taskId);
      const current = await tx.timeLog.findFirst({ where: { id: logId, taskId } });
      if (!current) throw notFound('Time log not found');
      assertResourceInScope(req, current.resourceId);
      assertProjectOpen(task.project);
      assertTaskAcceptsWork(task);
      const resourceId = body.resource_id ?? current.resourceId;
      assertResourceInScope(req, resourceId);
      const slotId = body.slot_id !== undefined ? body.slot_id : current.slotId;
      await assertLogRefs(tx, taskId, resourceId, slotId);
      const updated = await tx.timeLog.update({
        where: { id: logId },
        data: {
          resourceId,
          slotId,
          date: body.date !== undefined ? toDbDate(body.date) : undefined,
          hours: body.hours,
          notes: body.notes,
        },
      });
      const after = await recalcTaskProgress(tx, taskId);
      return { log: updated, notifications: await overPlannedAlerts(tx, task, after, req.user!.id) };
    });
    notifier.publish(notifications);
    await respond(res, log, taskId);
  });

  router.delete('/:logId', requirePermission(SECTION.timeLogs, 'delete'), async (req: Request, res: Response) => {
    const { taskId, logId } = logParamsSchema.parse(req.params);
    await prisma.$transaction(async (tx) => {
      await lockTask(tx, taskId);
      const task = await findTask(tx, taskId);
      const current = await tx.timeLog.findFirst({ where: { id: logId, taskId } });
      if (!current) throw notFound('Time log not found');
      assertResourceInScope(req, current.resourceId);
      assertProjectOpen(task.project);
      assertTaskAcceptsWork(task);
      await tx.timeLog.delete({ where: { id: logId } });
      await recalcTaskProgress(tx, taskId);
    });
    const task = await findTask(prisma, taskId);
    sendOk(res, { deleted: true, task: await serializeTaskWithAllocation(prisma, task) });
  });

  return router;
}
