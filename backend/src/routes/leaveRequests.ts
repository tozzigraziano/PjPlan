import { Router, type Request, type Response } from 'express';
import { LeaveStatus, LeaveType, type LeaveRequest } from '@prisma/client';
import { z } from 'zod';
import type { AppDeps } from '../deps';
import { timeToMinutes, toDbDate, toDbTime, toISODate } from '../lib/dates';
import { conflict, forbidden, notFound, unprocessable } from '../lib/errors';
import { SECTION } from '../lib/permissions';
import { sendOk } from '../lib/response';
import { assertResourceInScope, isOwnScope, scopedResourceId } from '../lib/scope';
import { serializeAbsence, serializeLeaveRequest, serializePermit } from '../lib/serializers';
import { dateSchema, idParamSchema, idSchema, paramIdSchema, textSchema, timeSchema } from '../lib/validate';
import { createAuthMiddleware } from '../middleware/auth';

const requestFields = {
  type: z.enum(LeaveType),
  start_date: dateSchema,
  end_date: dateSchema.nullable().optional(),
  start_time: timeSchema.nullable().optional(),
  end_time: timeSchema.nullable().optional(),
  notes: textSchema().optional(),
};
const createSchema = z.strictObject({ ...requestFields, resource_id: idSchema.optional() });
const updateSchema = z.strictObject({
  ...requestFields,
  type: requestFields.type.optional(),
  start_date: dateSchema.optional(),
  admin_notes: textSchema().optional(),
});
const decisionSchema = z.strictObject({ admin_notes: textSchema().optional() });

const listQuerySchema = z.object({
  status: z.enum(LeaveStatus).optional(),
  type: z.enum(LeaveType).optional(),
  resource_id: paramIdSchema.optional(),
  from: dateSchema.optional(),
  to: dateSchema.optional(),
});

interface LeaveShape {
  startDate: Date;
  endDate: Date | null;
  startTime: Date | null;
  endTime: Date | null;
}

/**
 * Due forme di richiesta (coerenti con absences/permits):
 * - intervallo di giorni (end_date opzionale = giorno singolo, senza orari) → all'approvazione diventa un'assenza;
 * - fascia oraria in un solo giorno (start_time + end_time, end_date nullo o uguale a start_date) → un permesso.
 */
function validateShape(shape: LeaveShape): void {
  const hasStart = shape.startTime !== null;
  const hasEnd = shape.endTime !== null;
  if (hasStart !== hasEnd) {
    throw unprocessable('start_time and end_time must be provided together', 'INVALID_TIME_RANGE');
  }
  if (hasStart) {
    if (shape.endDate !== null && shape.endDate.getTime() !== shape.startDate.getTime()) {
      throw unprocessable('A time-range request must be on a single day', 'INVALID_LEAVE_RANGE');
    }
    if (timeToMinutes(shape.startTime!) >= timeToMinutes(shape.endTime!)) {
      throw unprocessable('start_time must be before end_time', 'INVALID_TIME_RANGE');
    }
  } else if (shape.endDate !== null && shape.endDate < shape.startDate) {
    throw unprocessable('start_date must be on or before end_date', 'INVALID_DATE_RANGE');
  }
}

const mergeValue = (value: string | null | undefined, convert: (v: string) => Date, current: Date | null) =>
  value === undefined ? current : value === null ? null : convert(value);

const alreadyDecided = (request: Pick<LeaveRequest, 'status'>) =>
  conflict(`The leave request is already ${request.status}`, 'LEAVE_REQUEST_ALREADY_DECIDED');

/** Notifica al richiedente l'esito (approvata/rifiutata) della richiesta, salvo che l'abbia deciso lui stesso. */
function decisionNotification(request: LeaveRequest, actorId: number) {
  if (request.requestedBy === actorId) return [];
  const period = request.endDate
    ? `${toISODate(request.startDate)} - ${toISODate(request.endDate)}`
    : toISODate(request.startDate);
  const outcome = request.status === 'approved' ? 'approved' : 'rejected';
  return [
    {
      userId: request.requestedBy,
      type: `leave_${outcome}`,
      message: `Your ${request.type} request (${period}) was ${outcome}`,
      link: '/leave-requests',
    },
  ];
}

export function createLeaveRequestsRouter(deps: AppDeps): Router {
  const { prisma, notifier } = deps;
  const router = Router();
  const { authenticate, requirePermission } = createAuthMiddleware(deps);

  router.use(authenticate);

  const findRequest = async (req: Request, id: number) => {
    const request = await prisma.leaveRequest.findUnique({ where: { id } });
    if (!request) throw notFound('Leave request not found');
    assertResourceInScope(req, request.resourceId);
    return request;
  };

  router.get('/', requirePermission(SECTION.leaveRequests, 'read'), async (req: Request, res: Response) => {
    const query = listQuerySchema.parse(req.query);
    const ownId = scopedResourceId(req);
    const requests = await prisma.leaveRequest.findMany({
      where: {
        resourceId: ownId ?? query.resource_id,
        status: query.status,
        type: query.type,
        ...(query.to ? { startDate: { lte: toDbDate(query.to) } } : {}),
        ...(query.from
          ? { OR: [{ endDate: { gte: toDbDate(query.from) } }, { endDate: null, startDate: { gte: toDbDate(query.from) } }] }
          : {}),
      },
      orderBy: [{ startDate: 'desc' }, { id: 'desc' }],
    });
    sendOk(res, requests.map(serializeLeaveRequest));
  });

  router.get('/:id', requirePermission(SECTION.leaveRequests, 'read'), async (req: Request, res: Response) => {
    const { id } = idParamSchema.parse(req.params);
    sendOk(res, serializeLeaveRequest(await findRequest(req, id)));
  });

  router.post('/', requirePermission(SECTION.leaveRequests, 'create'), async (req: Request, res: Response) => {
    const body = createSchema.parse(req.body);
    const resourceId = body.resource_id ?? req.user!.resourceId;
    if (resourceId == null) {
      throw unprocessable('resource_id is required (the user is not linked to a resource)', 'RESOURCE_REQUIRED');
    }
    if (isOwnScope(req) && resourceId !== req.user!.resourceId) {
      throw forbidden('You can only request leave for your own resource', 'OUT_OF_SCOPE');
    }
    const resource = await prisma.resource.findUnique({ where: { id: resourceId }, select: { id: true } });
    if (!resource) throw unprocessable('resource_id does not reference an existing resource', 'INVALID_RESOURCE');

    const shape: LeaveShape = {
      startDate: toDbDate(body.start_date),
      endDate: mergeValue(body.end_date, toDbDate, null),
      startTime: mergeValue(body.start_time, toDbTime, null),
      endTime: mergeValue(body.end_time, toDbTime, null),
    };
    validateShape(shape);
    const request = await prisma.leaveRequest.create({
      data: {
        resourceId,
        requestedBy: req.user!.id,
        type: body.type,
        ...shape,
        status: 'pending',
        notes: body.notes ?? null,
      },
    });
    sendOk(res, serializeLeaveRequest(request), 201);
  });

  // Solo le richieste ancora in attesa sono modificabili
  router.put('/:id', requirePermission(SECTION.leaveRequests, 'update'), async (req: Request, res: Response) => {
    const { id } = idParamSchema.parse(req.params);
    const body = updateSchema.parse(req.body);
    const current = await findRequest(req, id);
    if (current.status !== 'pending') throw alreadyDecided(current);

    const shape: LeaveShape = {
      startDate: body.start_date !== undefined ? toDbDate(body.start_date) : current.startDate,
      endDate: mergeValue(body.end_date, toDbDate, current.endDate),
      startTime: mergeValue(body.start_time, toDbTime, current.startTime),
      endTime: mergeValue(body.end_time, toDbTime, current.endTime),
    };
    validateShape(shape);
    const { count } = await prisma.leaveRequest.updateMany({
      where: { id, status: 'pending' },
      data: { type: body.type, ...shape, notes: body.notes, adminNotes: body.admin_notes },
    });
    if (count === 0) throw alreadyDecided(await findRequest(req, id));
    sendOk(res, serializeLeaveRequest(await findRequest(req, id)));
  });

  // Le richieste approvate non si eliminano: l'assenza/permesso generato si gestisce dalla risorsa
  router.delete('/:id', requirePermission(SECTION.leaveRequests, 'delete'), async (req: Request, res: Response) => {
    const { id } = idParamSchema.parse(req.params);
    const current = await findRequest(req, id);
    if (current.status === 'approved') throw alreadyDecided(current);
    const { count } = await prisma.leaveRequest.deleteMany({ where: { id, status: { not: 'approved' } } });
    if (count === 0) throw alreadyDecided({ status: 'approved' });
    sendOk(res, { deleted: true });
  });

  router.put(
    '/:id/approve',
    requirePermission(SECTION.leaveRequests, 'approve'),
    async (req: Request, res: Response) => {
      const { id } = idParamSchema.parse(req.params);
      const { admin_notes } = decisionSchema.parse(req.body ?? {});
      await findRequest(req, id);
      const result = await prisma.$transaction(async (tx) => {
        // Aggiornamento condizionato: due approvazioni concorrenti non possono creare due assenze
        const { count } = await tx.leaveRequest.updateMany({
          where: { id, status: 'pending' },
          data: { status: 'approved', adminNotes: admin_notes },
        });
        const request = await tx.leaveRequest.findUniqueOrThrow({ where: { id } });
        if (count === 0) throw alreadyDecided(request);

        const common = {
          resourceId: request.resourceId,
          approved: true,
          requestedBy: request.requestedBy,
          approvedBy: req.user!.id,
          notes: request.notes,
        };
        if (request.startTime && request.endTime) {
          const permit = await tx.permit.create({
            data: { ...common, date: request.startDate, startTime: request.startTime, endTime: request.endTime },
          });
          return { request, absence: null, permit: serializePermit(permit) };
        }
        const absence = await tx.absence.create({
          data: {
            ...common,
            startDate: request.startDate,
            endDate: request.endDate ?? request.startDate,
            type: request.type,
          },
        });
        return { request, absence: serializeAbsence(absence), permit: null };
      });
      await notifier.notify(decisionNotification(result.request, req.user!.id));
      sendOk(res, {
        leave_request: serializeLeaveRequest(result.request),
        absence: result.absence,
        permit: result.permit,
      });
    },
  );

  router.put(
    '/:id/reject',
    requirePermission(SECTION.leaveRequests, 'approve'),
    async (req: Request, res: Response) => {
      const { id } = idParamSchema.parse(req.params);
      const { admin_notes } = decisionSchema.parse(req.body ?? {});
      await findRequest(req, id);
      const { count } = await prisma.leaveRequest.updateMany({
        where: { id, status: 'pending' },
        data: { status: 'rejected', adminNotes: admin_notes },
      });
      const request = await findRequest(req, id);
      if (count === 0) throw alreadyDecided(request);
      await notifier.notify(decisionNotification(request, req.user!.id));
      sendOk(res, { leave_request: serializeLeaveRequest(request), absence: null, permit: null });
    },
  );

  return router;
}
