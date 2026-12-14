import { Router, type Request, type Response } from 'express';
import { AbsenceType } from '@prisma/client';
import { z } from 'zod';
import type { AppDeps } from '../deps';
import { timeToMinutes, toDbDate, toDbTime } from '../lib/dates';
import { conflict, notFound, unprocessable } from '../lib/errors';
import { SECTION, resourceTypeKey } from '../lib/permissions';
import { sendOk } from '../lib/response';
import { assertResourceInScope, scopedResourceId } from '../lib/scope';
import {
  serializeAbsence,
  serializePermit,
  serializeResource,
  serializeTravelBlock,
} from '../lib/serializers';
import {
  dateSchema,
  emailSchema,
  idParamSchema,
  idSchema,
  orderSchema,
  paramIdSchema,
  queryBooleanSchema,
  sortOrderSchema,
  textSchema,
  timeSchema,
} from '../lib/validate';
import { createAuthMiddleware } from '../middleware/auth';
import { DEFAULT_WORKING_DAYS, workingDaysSchema } from '../services/calendar';

const personNameSchema = z.string().trim().min(1).max(100);
// Indirizzo email opzionale della risorsa (destinatario delle email): stringa vuota = nessun indirizzo
const optionalEmailSchema = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? null : value),
  emailSchema.nullable(),
);

const resourceFields = {
  first_name: personNameSchema,
  last_name: personNameSchema,
  resource_type_id: idSchema,
  role_label: textSchema(100).optional(),
  email: optionalEmailSchema.optional(),
  department: textSchema(100).optional(),
  color: textSchema(30).optional(),
  icon: textSchema(100).optional(),
  hidden: z.boolean().optional(),
  sort_order: sortOrderSchema.optional(),
  hours_per_day: z.number().finite().gt(0).max(24).optional(),
  // 0 = domenica ... 6 = sabato
  working_days: workingDaysSchema.optional(),
};
const createResourceSchema = z.strictObject(resourceFields);
const updateResourceSchema = z.strictObject({
  ...resourceFields,
  first_name: personNameSchema.optional(),
  last_name: personNameSchema.optional(),
  resource_type_id: idSchema.optional(),
});

const listQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  resource_type_id: paramIdSchema.optional(),
  department: z.string().trim().max(100).optional(),
  hidden: queryBooleanSchema.optional(),
});

const rangeQuerySchema = z.object({ from: dateSchema.optional(), to: dateSchema.optional() });

const absenceSchema = z.strictObject({
  start_date: dateSchema,
  end_date: dateSchema,
  type: z.enum(AbsenceType),
  approved: z.boolean().optional(),
  notes: textSchema().optional(),
});

const permitSchema = z.strictObject({
  date: dateSchema,
  start_time: timeSchema,
  end_time: timeSchema,
  approved: z.boolean().optional(),
  notes: textSchema().optional(),
});

const travelBlockSchema = z.strictObject({
  start_date: dateSchema,
  end_date: dateSchema,
  notes: textSchema().optional(),
});

const childParamsSchema = z.object({ id: paramIdSchema, childId: paramIdSchema });

function assertDateRange(start: string, end: string): void {
  if (start > end) throw unprocessable('start_date must be on or before end_date', 'INVALID_DATE_RANGE');
}

/** Filtro "si sovrappone all'intervallo [from, to]" per righe con start_date/end_date. */
function overlapFilter(from?: string, to?: string) {
  return {
    ...(to ? { startDate: { lte: toDbDate(to) } } : {}),
    ...(from ? { endDate: { gte: toDbDate(from) } } : {}),
  };
}

export function createResourcesRouter(deps: AppDeps): Router {
  const { prisma } = deps;
  const router = Router();
  const { authenticate, requirePermission, assertPermission } = createAuthMiddleware(deps);

  router.use(authenticate);

  const findResource = async (id: number) => {
    const resource = await prisma.resource.findUnique({ where: { id } });
    if (!resource) throw notFound('Resource not found');
    return resource;
  };

  const assertResourceType = async (id: number) => {
    const type = await prisma.resourceType.findUnique({ where: { id }, select: { id: true } });
    if (!type) throw unprocessable('resource_type_id does not reference an existing resource type', 'INVALID_RESOURCE_TYPE');
  };

  // --- Risorse ---
  // Le scritture richiedono, oltre al permesso sulla sezione "resources", lo stesso permesso sulla chiave
  // dinamica del tipo risorsa (resource_type:<id>), configurabile dalla matrice permessi (specifica, sezione 3).

  router.get('/', requirePermission(SECTION.resources, 'read'), async (req: Request, res: Response) => {
    const query = listQuerySchema.parse(req.query);
    const ownId = scopedResourceId(req);
    const resources = await prisma.resource.findMany({
      where: {
        id: ownId,
        resourceTypeId: query.resource_type_id,
        department: query.department,
        hidden: query.hidden,
        ...(query.q
          ? {
              OR: [
                { firstName: { contains: query.q, mode: 'insensitive' } },
                { lastName: { contains: query.q, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: [{ sortOrder: 'asc' }, { lastName: 'asc' }, { id: 'asc' }],
    });
    sendOk(res, resources.map(serializeResource));
  });

  router.get('/:id', requirePermission(SECTION.resources, 'read'), async (req: Request, res: Response) => {
    const { id } = idParamSchema.parse(req.params);
    assertResourceInScope(req, id);
    sendOk(res, serializeResource(await findResource(id)));
  });

  router.post('/', requirePermission(SECTION.resources, 'create'), async (req: Request, res: Response) => {
    const body = createResourceSchema.parse(req.body);
    await assertResourceType(body.resource_type_id);
    await assertPermission(req.user!, resourceTypeKey(body.resource_type_id), 'create');
    const resource = await prisma.resource.create({
      data: {
        firstName: body.first_name,
        lastName: body.last_name,
        resourceTypeId: body.resource_type_id,
        roleLabel: body.role_label ?? null,
        email: body.email ?? null,
        department: body.department ?? null,
        color: body.color ?? null,
        icon: body.icon ?? null,
        hidden: body.hidden ?? false,
        sortOrder: body.sort_order ?? 0,
        hoursPerDay: body.hours_per_day ?? 8,
        workingDays: body.working_days ?? DEFAULT_WORKING_DAYS,
      },
    });
    sendOk(res, serializeResource(resource), 201);
  });

  router.put('/:id', requirePermission(SECTION.resources, 'update'), async (req: Request, res: Response) => {
    const { id } = idParamSchema.parse(req.params);
    const body = updateResourceSchema.parse(req.body);
    const current = await findResource(id);
    await assertPermission(req.user!, resourceTypeKey(current.resourceTypeId), 'update');
    if (body.resource_type_id !== undefined && body.resource_type_id !== current.resourceTypeId) {
      await assertResourceType(body.resource_type_id);
      await assertPermission(req.user!, resourceTypeKey(body.resource_type_id), 'update');
    }
    const resource = await prisma.resource.update({
      where: { id },
      data: {
        firstName: body.first_name,
        lastName: body.last_name,
        resourceTypeId: body.resource_type_id,
        roleLabel: body.role_label,
        email: body.email,
        department: body.department,
        color: body.color,
        icon: body.icon,
        hidden: body.hidden,
        sortOrder: body.sort_order,
        hoursPerDay: body.hours_per_day,
        workingDays: body.working_days,
      },
    });
    sendOk(res, serializeResource(resource));
  });

  router.put('/:id/order', requirePermission(SECTION.resources, 'update'), async (req: Request, res: Response) => {
    const { id } = idParamSchema.parse(req.params);
    const { sort_order } = orderSchema.parse(req.body);
    const current = await findResource(id);
    await assertPermission(req.user!, resourceTypeKey(current.resourceTypeId), 'update');
    const resource = await prisma.resource.update({ where: { id }, data: { sortOrder: sort_order } });
    sendOk(res, serializeResource(resource));
  });

  // Slot, assenze, permessi e blocchi trasferte sono eliminati in cascata; le ore consuntivate no
  router.delete('/:id', requirePermission(SECTION.resources, 'delete'), async (req: Request, res: Response) => {
    const { id } = idParamSchema.parse(req.params);
    const current = await findResource(id);
    await assertPermission(req.user!, resourceTypeKey(current.resourceTypeId), 'delete');
    const logs = await prisma.timeLog.count({ where: { resourceId: id } });
    if (logs > 0) throw conflict('The resource has logged hours and cannot be deleted', 'RESOURCE_IN_USE');
    await prisma.resource.delete({ where: { id } });
    sendOk(res, { deleted: true });
  });

  // --- Assenze (inserimento diretto da parte di chi gestisce le risorse: approvate di default) ---

  router.get('/:id/absences', requirePermission(SECTION.absences, 'read'), async (req: Request, res: Response) => {
    const { id } = idParamSchema.parse(req.params);
    const { from, to } = rangeQuerySchema.parse(req.query);
    assertResourceInScope(req, id);
    await findResource(id);
    const absences = await prisma.absence.findMany({
      where: { resourceId: id, ...overlapFilter(from, to) },
      orderBy: [{ startDate: 'asc' }, { id: 'asc' }],
    });
    sendOk(res, absences.map(serializeAbsence));
  });

  router.post('/:id/absences', requirePermission(SECTION.absences, 'create'), async (req: Request, res: Response) => {
    const { id } = idParamSchema.parse(req.params);
    const body = absenceSchema.parse(req.body);
    assertResourceInScope(req, id);
    assertDateRange(body.start_date, body.end_date);
    await findResource(id);
    const approved = body.approved ?? true;
    const absence = await prisma.absence.create({
      data: {
        resourceId: id,
        startDate: toDbDate(body.start_date),
        endDate: toDbDate(body.end_date),
        type: body.type,
        approved,
        requestedBy: req.user!.id,
        approvedBy: approved ? req.user!.id : null,
        notes: body.notes ?? null,
      },
    });
    sendOk(res, serializeAbsence(absence), 201);
  });

  router.delete(
    '/:id/absences/:childId',
    requirePermission(SECTION.absences, 'delete'),
    async (req: Request, res: Response) => {
      const { id, childId } = childParamsSchema.parse(req.params);
      assertResourceInScope(req, id);
      const { count } = await prisma.absence.deleteMany({ where: { id: childId, resourceId: id } });
      if (count === 0) throw notFound('Absence not found');
      sendOk(res, { deleted: true });
    },
  );

  // --- Permessi orari ---

  router.get('/:id/permits', requirePermission(SECTION.permits, 'read'), async (req: Request, res: Response) => {
    const { id } = idParamSchema.parse(req.params);
    const { from, to } = rangeQuerySchema.parse(req.query);
    assertResourceInScope(req, id);
    await findResource(id);
    const permits = await prisma.permit.findMany({
      where: {
        resourceId: id,
        date: { ...(from ? { gte: toDbDate(from) } : {}), ...(to ? { lte: toDbDate(to) } : {}) },
      },
      orderBy: [{ date: 'asc' }, { startTime: 'asc' }, { id: 'asc' }],
    });
    sendOk(res, permits.map(serializePermit));
  });

  router.post('/:id/permits', requirePermission(SECTION.permits, 'create'), async (req: Request, res: Response) => {
    const { id } = idParamSchema.parse(req.params);
    const body = permitSchema.parse(req.body);
    assertResourceInScope(req, id);
    const startTime = toDbTime(body.start_time);
    const endTime = toDbTime(body.end_time);
    if (timeToMinutes(startTime) >= timeToMinutes(endTime)) {
      throw unprocessable('start_time must be before end_time', 'INVALID_TIME_RANGE');
    }
    await findResource(id);
    const approved = body.approved ?? true;
    const permit = await prisma.permit.create({
      data: {
        resourceId: id,
        date: toDbDate(body.date),
        startTime,
        endTime,
        approved,
        requestedBy: req.user!.id,
        approvedBy: approved ? req.user!.id : null,
        notes: body.notes ?? null,
      },
    });
    sendOk(res, serializePermit(permit), 201);
  });

  router.delete(
    '/:id/permits/:childId',
    requirePermission(SECTION.permits, 'delete'),
    async (req: Request, res: Response) => {
      const { id, childId } = childParamsSchema.parse(req.params);
      assertResourceInScope(req, id);
      const { count } = await prisma.permit.deleteMany({ where: { id: childId, resourceId: id } });
      if (count === 0) throw notFound('Permit not found');
      sendOk(res, { deleted: true });
    },
  );

  // --- Blocchi trasferte (date in cui la risorsa non è disponibile a trasferte/spostamenti) ---

  router.get(
    '/:id/travel-blocks',
    requirePermission(SECTION.travelBlocks, 'read'),
    async (req: Request, res: Response) => {
      const { id } = idParamSchema.parse(req.params);
      const { from, to } = rangeQuerySchema.parse(req.query);
      assertResourceInScope(req, id);
      await findResource(id);
      const blocks = await prisma.resourceTravelBlock.findMany({
        where: { resourceId: id, ...overlapFilter(from, to) },
        orderBy: [{ startDate: 'asc' }, { id: 'asc' }],
      });
      sendOk(res, blocks.map(serializeTravelBlock));
    },
  );

  router.post(
    '/:id/travel-blocks',
    requirePermission(SECTION.travelBlocks, 'create'),
    async (req: Request, res: Response) => {
      const { id } = idParamSchema.parse(req.params);
      const body = travelBlockSchema.parse(req.body);
      assertResourceInScope(req, id);
      assertDateRange(body.start_date, body.end_date);
      await findResource(id);
      const block = await prisma.resourceTravelBlock.create({
        data: {
          resourceId: id,
          startDate: toDbDate(body.start_date),
          endDate: toDbDate(body.end_date),
          notes: body.notes ?? null,
        },
      });
      sendOk(res, serializeTravelBlock(block), 201);
    },
  );

  router.delete(
    '/:id/travel-blocks/:childId',
    requirePermission(SECTION.travelBlocks, 'delete'),
    async (req: Request, res: Response) => {
      const { id, childId } = childParamsSchema.parse(req.params);
      assertResourceInScope(req, id);
      const { count } = await prisma.resourceTravelBlock.deleteMany({ where: { id: childId, resourceId: id } });
      if (count === 0) throw notFound('Travel block not found');
      sendOk(res, { deleted: true });
    },
  );

  return router;
}
