import { Router, type Request, type Response } from 'express';
import type { AllocationSlot } from '@prisma/client';
import { z } from 'zod';
import type { AppDeps } from '../deps';
import type { SlotIssue, SlotParams } from '../lib/capacity';
import { rescaleAllocatedHours } from '../lib/capacity';
import { toDbDate, toISODate } from '../lib/dates';
import { notFound } from '../lib/errors';
import { SECTION } from '../lib/permissions';
import { round2 } from '../lib/progress';
import { sendOk } from '../lib/response';
import { scopedResourceId } from '../lib/scope';
import { serializeSlot, serializeTask } from '../lib/serializers';
import {
  allocatedHoursSchema,
  dateSchema,
  idSchema,
  loadPctSchema,
  overtimeHoursSchema,
  paramIdSchema,
  textSchema,
} from '../lib/validate';
import { createAuthMiddleware } from '../middleware/auth';
import {
  assertNoSlotErrors,
  checkSlot,
  computeSlotCapacity,
  overAllocationWarning,
} from '../services/slots';
import { slotConflictNotifications } from '../services/taskAlerts';
import { taskLinkIds } from '../services/taskLinks';
import type { Db } from '../services/calendar';
import {
  allocatedHoursByTask,
  assertProjectOpen,
  assertTaskAcceptsWork,
  findTask,
  lockTask,
  type TaskWithProject,
} from '../services/tasks';

const slotFields = {
  resource_id: idSchema,
  start_date: dateSchema,
  end_date: dateSchema,
  allocated_hours: allocatedHoursSchema,
  load_pct: loadPctSchema.optional(),
  overtime_hours_per_day: overtimeHoursSchema.optional(),
  allow_saturday: z.boolean().optional(),
  allow_sunday: z.boolean().optional(),
  allow_holidays: z.boolean().optional(),
  notes: textSchema().optional(),
};
const createSlotSchema = z.strictObject(slotFields);
const updateSlotSchema = z.strictObject({
  ...slotFields,
  resource_id: idSchema.optional(),
  start_date: dateSchema.optional(),
  end_date: dateSchema.optional(),
  allocated_hours: allocatedHoursSchema.optional(),
});

const taskParamsSchema = z.object({ taskId: paramIdSchema });
const slotParamsSchema = z.object({ taskId: paramIdSchema, slotId: paramIdSchema });
const listQuerySchema = z.object({ resource_id: paramIdSchema.optional() });

function slotParams(slot: AllocationSlot, plantId: number | null): SlotParams {
  return {
    startDate: toISODate(slot.startDate),
    endDate: toISODate(slot.endDate),
    loadPct: slot.loadPct,
    overtimeHoursPerDay: slot.overtimeHoursPerDay,
    allowSaturday: slot.allowSaturday,
    allowSunday: slot.allowSunday,
    allowHolidays: slot.allowHolidays,
    plantId,
  };
}

/** Riepilogo del task (ore assegnate/non assegnate aggiornate) + avvisi, restituito da ogni operazione sugli slot. */
async function taskSummary(db: Db, task: TaskWithProject) {
  const allocated = (await allocatedHoursByTask(db, [task.id])).get(task.id) ?? 0;
  return {
    task: serializeTask(task, allocated, await taskLinkIds(db, task.id)),
    overAllocation: overAllocationWarning(task.plannedHours, round2(allocated)),
  };
}

const withWarnings = (warnings: SlotIssue[], extra: SlotIssue | null) => (extra ? [...warnings, extra] : warnings);

/**
 * GET/POST/PUT/DELETE /tasks/:taskId/slots
 * Le ore assegnate del task sono sempre la somma dei suoi slot: accorciando, spostando o eliminando uno slot
 * le ore non più coperte tornano automaticamente "non assegnate" (nessuna tabella di interruzione).
 */
export function createSlotsRouter(deps: AppDeps): Router {
  const { env, prisma, notifier } = deps;
  const router = Router({ mergeParams: true });
  const { authenticate, requirePermission } = createAuthMiddleware(deps);

  router.use(authenticate);

  router.get('/', requirePermission(SECTION.allocationSlots, 'read'), async (req: Request, res: Response) => {
    const { taskId } = taskParamsSchema.parse(req.params);
    const query = listQuerySchema.parse(req.query);
    await findTask(prisma, taskId);
    const slots = await prisma.allocationSlot.findMany({
      where: { taskId, resourceId: scopedResourceId(req) ?? query.resource_id },
      orderBy: [{ startDate: 'asc' }, { id: 'asc' }],
    });
    sendOk(res, slots.map(serializeSlot));
  });

  router.get('/:slotId', requirePermission(SECTION.allocationSlots, 'read'), async (req: Request, res: Response) => {
    const { taskId, slotId } = slotParamsSchema.parse(req.params);
    const ownId = scopedResourceId(req);
    const slot = await prisma.allocationSlot.findFirst({ where: { id: slotId, taskId, resourceId: ownId } });
    if (!slot) throw notFound('Slot not found');
    sendOk(res, serializeSlot(slot));
  });

  // Gli override allow_* non indicati ereditano i flag del task (saturday_work, sunday_work, holiday_work)
  router.post('/', requirePermission(SECTION.allocationSlots, 'create'), async (req: Request, res: Response) => {
    const { taskId } = taskParamsSchema.parse(req.params);
    const body = createSlotSchema.parse(req.body);
    const result = await prisma.$transaction(async (tx) => {
      await lockTask(tx, taskId);
      const task = await findTask(tx, taskId);
      assertProjectOpen(task.project);
      assertTaskAcceptsWork(task);
      const params: SlotParams = {
        startDate: body.start_date,
        endDate: body.end_date,
        loadPct: body.load_pct ?? 100,
        overtimeHoursPerDay: body.overtime_hours_per_day ?? 0,
        allowSaturday: body.allow_saturday ?? task.saturdayWork,
        allowSunday: body.allow_sunday ?? task.sundayWork,
        allowHolidays: body.allow_holidays ?? task.holidayWork,
        plantId: task.plantId,
      };
      const { evaluation } = await checkSlot(tx, env, {
        resourceId: body.resource_id,
        params,
        allocatedHours: body.allocated_hours,
        locationType: task.locationType,
      });
      assertNoSlotErrors(evaluation);
      const slot = await tx.allocationSlot.create({
        data: {
          taskId,
          resourceId: body.resource_id,
          startDate: toDbDate(params.startDate),
          endDate: toDbDate(params.endDate),
          allocatedHours: round2(body.allocated_hours),
          loadPct: params.loadPct,
          overtimeHoursPerDay: params.overtimeHoursPerDay,
          allowSaturday: params.allowSaturday,
          allowSunday: params.allowSunday,
          allowHolidays: params.allowHolidays,
          notes: body.notes ?? null,
        },
      });
      const summary = await taskSummary(tx, task);
      return { slot, evaluation, summary, task };
    });
    const warnings = withWarnings(result.evaluation.warnings, result.summary.overAllocation);
    await notifier.notify(await slotConflictNotifications(prisma, result.task, body.resource_id, warnings, req.user!.id));
    sendOk(
      res,
      {
        slot: serializeSlot(result.slot),
        task: result.summary.task,
        usable_days: result.evaluation.usable_days,
        capacity_hours: result.evaluation.capacity_hours,
        normal_capacity_hours: result.evaluation.normal_capacity_hours,
        overtime_hours: result.evaluation.overtime_hours,
        warnings,
      },
      201,
    );
  });

  /**
   * Modifica (spostamento, accorciamento, cambio risorsa, ...). Se cambiano date/override/carico/risorsa e
   * allocated_hours non è indicato, le ore vengono riscalate mantenendo costante il rapporto ore/capacità.
   */
  router.put(
    '/:slotId',
    requirePermission(SECTION.allocationSlots, 'update'),
    async (req: Request, res: Response) => {
      const { taskId, slotId } = slotParamsSchema.parse(req.params);
      const body = updateSlotSchema.parse(req.body);
      const result = await prisma.$transaction(async (tx) => {
        await lockTask(tx, taskId);
        const task = await findTask(tx, taskId);
        assertProjectOpen(task.project);
        assertTaskAcceptsWork(task);
        const slot = await tx.allocationSlot.findFirst({ where: { id: slotId, taskId } });
        if (!slot) throw notFound('Slot not found');

        const previous = slotParams(slot, task.plantId);
        const params: SlotParams = {
          startDate: body.start_date ?? previous.startDate,
          endDate: body.end_date ?? previous.endDate,
          loadPct: body.load_pct ?? previous.loadPct,
          overtimeHoursPerDay: body.overtime_hours_per_day ?? previous.overtimeHoursPerDay,
          allowSaturday: body.allow_saturday ?? previous.allowSaturday,
          allowSunday: body.allow_sunday ?? previous.allowSunday,
          allowHolidays: body.allow_holidays ?? previous.allowHolidays,
          plantId: task.plantId,
        };
        const resourceId = body.resource_id ?? slot.resourceId;
        const planningChanged =
          resourceId !== slot.resourceId ||
          (['startDate', 'endDate', 'loadPct', 'overtimeHoursPerDay', 'allowSaturday', 'allowSunday', 'allowHolidays'] as const).some(
            (key) => params[key] !== previous[key],
          );

        let allocatedHours = body.allocated_hours ?? slot.allocatedHours;
        if (body.allocated_hours === undefined && planningChanged) {
          const previousCapacity = await computeSlotCapacity(tx, env, slot.resourceId, previous);
          const newCapacity = await computeSlotCapacity(tx, env, resourceId, params);
          allocatedHours = rescaleAllocatedHours(slot.allocatedHours, previousCapacity, newCapacity);
        }

        const { evaluation } = await checkSlot(tx, env, {
          resourceId,
          params,
          allocatedHours,
          locationType: task.locationType,
          excludeSlotId: slot.id,
        });
        // Senza modifiche di pianificazione o di ore (es. solo note) i vincoli non vengono rivalutati come bloccanti
        if (planningChanged || body.allocated_hours !== undefined) assertNoSlotErrors(evaluation);

        const updated = await tx.allocationSlot.update({
          where: { id: slot.id },
          data: {
            resourceId,
            startDate: toDbDate(params.startDate),
            endDate: toDbDate(params.endDate),
            allocatedHours: round2(allocatedHours),
            loadPct: params.loadPct,
            overtimeHoursPerDay: params.overtimeHoursPerDay,
            allowSaturday: params.allowSaturday,
            allowSunday: params.allowSunday,
            allowHolidays: params.allowHolidays,
            notes: body.notes,
          },
        });
        const summary = await taskSummary(tx, task);
        return { slot: updated, evaluation, summary, task, planningChanged: planningChanged || body.allocated_hours !== undefined };
      });
      const warnings = withWarnings(result.evaluation.warnings, result.summary.overAllocation);
      // Solo se la modifica incide sulla pianificazione (non per una semplice modifica delle note)
      if (result.planningChanged) {
        await notifier.notify(
          await slotConflictNotifications(prisma, result.task, result.slot.resourceId, warnings, req.user!.id),
        );
      }
      sendOk(res, {
        slot: serializeSlot(result.slot),
        task: result.summary.task,
        usable_days: result.evaluation.usable_days,
        capacity_hours: result.evaluation.capacity_hours,
        normal_capacity_hours: result.evaluation.normal_capacity_hours,
        overtime_hours: result.evaluation.overtime_hours,
        warnings,
      });
    },
  );

  // Consentita anche su task completed/cancelled (libera il calendario della risorsa); i time_logs restano (slot_id → null)
  router.delete(
    '/:slotId',
    requirePermission(SECTION.allocationSlots, 'delete'),
    async (req: Request, res: Response) => {
      const { taskId, slotId } = slotParamsSchema.parse(req.params);
      const task = await prisma.$transaction(async (tx) => {
        await lockTask(tx, taskId);
        const current = await findTask(tx, taskId);
        assertProjectOpen(current.project);
        const { count } = await tx.allocationSlot.deleteMany({ where: { id: slotId, taskId } });
        if (count === 0) throw notFound('Slot not found');
        return (await taskSummary(tx, current)).task;
      });
      sendOk(res, { deleted: true, task });
    },
  );

  return router;
}
