import { Router, type Request, type Response } from 'express';
import { LocationType } from '@prisma/client';
import { z } from 'zod';
import type { AppDeps } from '../deps';
import type { SlotParams } from '../lib/capacity';
import { toISODate } from '../lib/dates';
import { SECTION } from '../lib/permissions';
import { round2 } from '../lib/progress';
import { sendOk } from '../lib/response';
import { isOwnScope } from '../lib/scope';
import { allocatedHoursSchema, dateSchema, idSchema, loadPctSchema } from '../lib/validate';
import { createAuthMiddleware } from '../middleware/auth';
import { checkSlot } from '../services/slots';
import { findTask } from '../services/tasks';
import { computeWarnings } from '../services/warnings';

const checkConflictsSchema = z.strictObject({
  resource_id: idSchema,
  start_date: dateSchema,
  end_date: dateSchema,
  allocated_hours: allocatedHoursSchema.optional(),
  load_pct: loadPctSchema.optional(),
  allow_saturday: z.boolean().optional(),
  allow_sunday: z.boolean().optional(),
  allow_holidays: z.boolean().optional(),
  // Task di riferimento: fornisce luogo (blocchi trasferte), sede (festività locali) e flag di default
  task_id: idSchema.optional(),
  location_type: z.enum(LocationType).optional(),
  exclude_slot_id: idSchema.optional(),
});

const warningsQuerySchema = z.object({
  from: dateSchema.optional(),
  days: z.coerce.number().int().min(0).max(365).default(14),
});

/** POST /utils/check-conflicts: anteprima della valutazione di uno slot, senza salvarlo. GET /utils/warnings: avvisi. */
export function createUtilsRouter(deps: AppDeps): Router {
  const { env, prisma } = deps;
  const router = Router();
  const { authenticate, requirePermission } = createAuthMiddleware(deps);

  router.use(authenticate);

  router.post(
    '/check-conflicts',
    requirePermission(SECTION.allocationSlots, 'read'),
    async (req: Request, res: Response) => {
      const body = checkConflictsSchema.parse(req.body);
      const task = body.task_id !== undefined ? await findTask(prisma, body.task_id) : null;
      const params: SlotParams = {
        startDate: body.start_date,
        endDate: body.end_date,
        loadPct: body.load_pct ?? 100,
        allowSaturday: body.allow_saturday ?? task?.saturdayWork ?? false,
        allowSunday: body.allow_sunday ?? task?.sundayWork ?? false,
        allowHolidays: body.allow_holidays ?? task?.holidayWork ?? false,
        plantId: task?.plantId ?? null,
      };
      const { evaluation, allocatedHours } = await checkSlot(prisma, env, {
        resourceId: body.resource_id,
        params,
        allocatedHours: body.allocated_hours,
        locationType: body.location_type ?? task?.locationType ?? 'sede',
        excludeSlotId: body.exclude_slot_id,
      });
      sendOk(res, { ...evaluation, allocated_hours: round2(allocatedHours) });
    },
  );

  /**
   * GET /utils/warnings?from=YYYY-MM-DD&days=14: avvisi correnti (sola lettura) sui task e sugli slot dei progetti
   * aperti, nella finestra [from, from + days] (default: oggi, 14 giorni). Forma della risposta:
   *  imminent_deadlines: task aperti con scadenza entro la finestra (anche scaduti) e ore rimanenti > 0;
   *  over_planned_tasks: task aperti con logged_hours > planned_hours;
   *  slot_conflicts: per risorsa, SLOT_OVERLAP (giorni con più slot) e RESOURCE_OVERLOAD (carico oltre la capacità);
   *  travel_conflicts: slot di task presso il cliente in giorni di blocco trasferte della risorsa.
   * Con data_scope 'own' (sezione allocation_slots) solo task dell'utente o della sua risorsa.
   */
  router.get(
    '/warnings',
    requirePermission(SECTION.tasks, 'read'),
    requirePermission(SECTION.allocationSlots, 'read'),
    async (req: Request, res: Response) => {
      const query = warningsQuerySchema.parse(req.query);
      const own = isOwnScope(req);
      const warnings = await computeWarnings(prisma, env, {
        from: query.from ?? toISODate(new Date()),
        days: query.days,
        ownUserId: own ? req.user!.id : undefined,
        ownResourceId: own ? (req.user!.resourceId ?? -1) : undefined,
      });
      sendOk(res, { generated_at: new Date().toISOString(), ...warnings });
    },
  );

  return router;
}
