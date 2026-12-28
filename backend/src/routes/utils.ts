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
import { allocatedHoursSchema, dateSchema, idSchema, loadPctSchema, overtimeHoursSchema } from '../lib/validate';
import { createAuthMiddleware } from '../middleware/auth';
import { checkSlot } from '../services/slots';
import { findProject, findTask } from '../services/tasks';
import { recalculateDates } from '../services/taskLinks';
import { computeWarnings } from '../services/warnings';

const checkConflictsSchema = z.strictObject({
  resource_id: idSchema,
  start_date: dateSchema,
  end_date: dateSchema,
  allocated_hours: allocatedHoursSchema.optional(),
  load_pct: loadPctSchema.optional(),
  overtime_hours_per_day: overtimeHoursSchema.optional(),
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

const calculateDatesSchema = z
  .strictObject({ project_id: idSchema.optional(), task_id: idSchema.optional(), reset: z.boolean().optional() })
  .refine((body) => (body.project_id === undefined) !== (body.task_id === undefined), {
    message: 'Provide exactly one of project_id or task_id',
  });

/** POST /utils/check-conflicts: anteprima della valutazione di uno slot, senza salvarlo. GET /utils/warnings: avvisi. POST /utils/calculate-dates: date dai collegamenti. */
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
        overtimeHoursPerDay: body.overtime_hours_per_day ?? 0,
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
   * POST /utils/calculate-dates { project_id } | { task_id }: ricalcola start_date/due_date dai collegamenti dei
   * task (inizio = primo giorno lavorativo dopo la scadenza più tarda dei predecessori; fine = ultimo giorno
   * lavorativo prima dell'inizio più vicino dei successori; l'altra data è calcolata dalle ore pianificate e dalle
   * ore giornaliere per luogo di esecuzione, setting `task_daily_hours`), propagando ai task dipendenti. Con task_id: quel task e quelli che ne dipendono; con project_id:
   * tutto il progetto. Un progetto chiuso non viene toccato (`skipped: true`). Risposta: `changed` (task con date
   * variate, con valori prima/dopo), `conflicts` (task con vincoli incompatibili, lasciati invariati).
   * Con `reset: true` anche le date inserite a mano dei task con collegamenti si rifanno da collegamenti e ore.
   */
  router.post('/calculate-dates', requirePermission(SECTION.tasks, 'update'), async (req: Request, res: Response) => {
    const body = calculateDatesSchema.parse(req.body);
    const result = await prisma.$transaction(async (tx) => {
      const projectId = body.project_id ?? (await findTask(tx, body.task_id!)).projectId;
      if (body.project_id !== undefined) await findProject(tx, projectId);
      return recalculateDates(tx, env, projectId, body.task_id !== undefined ? [body.task_id] : 'all', undefined, body.reset === true);
    });
    sendOk(res, result);
  });

  /**
   * GET /utils/warnings?from=YYYY-MM-DD&days=14: avvisi correnti (sola lettura) sui task e sugli slot dei progetti
   * aperti, nella finestra [from, from + days] (default: oggi, 14 giorni). Forma della risposta:
   *  imminent_deadlines: task aperti con scadenza entro la finestra (anche scaduti) e ore rimanenti > 0;
   *  over_planned_tasks: task aperti con logged_hours > planned_hours;
   *  slot_conflicts: per risorsa, RESOURCE_OVERLOAD (somma delle ore dei giorni oltre la capacità, straordinario
   *    dichiarato incluso; la sovrapposizione di slot entro la capacità non è un conflitto);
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
