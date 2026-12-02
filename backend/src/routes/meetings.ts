import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import type { AppDeps } from '../deps';
import { timeToMinutes, toDbDate, toDbTime } from '../lib/dates';
import { forbidden, notFound, unprocessable } from '../lib/errors';
import { SECTION } from '../lib/permissions';
import { sendOk } from '../lib/response';
import { isOwnScope, scopedResourceId } from '../lib/scope';
import { serializeMeeting } from '../lib/serializers';
import {
  dateSchema,
  idParamSchema,
  idSchema,
  markdownSchema,
  nameSchema,
  paramIdSchema,
  textSchema,
  timeSchema,
} from '../lib/validate';
import { createAuthMiddleware } from '../middleware/auth';
import type { Db } from '../services/calendar';
import { assertResourcesExist } from '../services/refs';
import { findOpenProject } from '../services/tasks';

const meetingFields = {
  project_id: idSchema.nullable().optional(),
  title: nameSchema,
  date: dateSchema,
  start_time: timeSchema.nullable().optional(),
  end_time: timeSchema.nullable().optional(),
  recurrent: z.boolean().optional(),
  // 0 = domenica ... 6 = sabato (solo per le riunioni ricorrenti)
  day_of_week: z.number().int().min(0).max(6).nullable().optional(),
  agenda: textSchema(20_000).optional(),
  minutes: markdownSchema.optional(),
  notes: textSchema(10_000).optional(),
  resource_ids: z.array(idSchema).max(200).optional(),
};
const createSchema = z.strictObject(meetingFields);
const updateSchema = z.strictObject({ ...meetingFields, title: nameSchema.optional(), date: dateSchema.optional() });

const listQuerySchema = z.object({
  project_id: paramIdSchema.optional(),
  resource_id: paramIdSchema.optional(),
  from: dateSchema.optional(),
  to: dateSchema.optional(),
});

const include = { participants: { select: { resourceId: true } } } as const;

/**
 * GET/POST/PUT/DELETE /meetings (minute e riunioni, collegate o meno a un progetto).
 * Con data_scope 'own' si vedono solo le riunioni a cui partecipa la risorsa dell'utente.
 */
export function createMeetingsRouter(deps: AppDeps): Router {
  const { prisma } = deps;
  const router = Router();
  const { authenticate, requirePermission } = createAuthMiddleware(deps);

  router.use(authenticate);

  const findMeeting = async (db: Db, req: Request, id: number) => {
    const meeting = await db.meeting.findUnique({ where: { id }, include });
    if (!meeting) throw notFound('Meeting not found');
    const own = scopedResourceId(req);
    if (own !== undefined && !meeting.participants.some((p) => p.resourceId === own)) {
      throw forbidden('The record is outside your data scope', 'OUT_OF_SCOPE');
    }
    return meeting;
  };

  function assertTimes(start: Date | null, end: Date | null): void {
    if (start && end && timeToMinutes(start) >= timeToMinutes(end)) {
      throw unprocessable('start_time must be before end_time', 'INVALID_TIME_RANGE');
    }
  }

  function assertRecurrence(recurrent: boolean, dayOfWeek: number | null): void {
    if (!recurrent && dayOfWeek !== null) {
      throw unprocessable('day_of_week is allowed only for recurrent meetings', 'INVALID_RECURRENCE');
    }
  }

  router.get('/', requirePermission(SECTION.meetings, 'read'), async (req: Request, res: Response) => {
    const query = listQuerySchema.parse(req.query);
    const resourceId = scopedResourceId(req) ?? query.resource_id;
    const meetings = await prisma.meeting.findMany({
      where: {
        projectId: query.project_id,
        ...(resourceId !== undefined ? { participants: { some: { resourceId } } } : {}),
        date: { ...(query.from ? { gte: toDbDate(query.from) } : {}), ...(query.to ? { lte: toDbDate(query.to) } : {}) },
      },
      include,
      orderBy: [{ date: 'asc' }, { startTime: 'asc' }, { id: 'asc' }],
    });
    sendOk(res, meetings.map(serializeMeeting));
  });

  router.get('/:id', requirePermission(SECTION.meetings, 'read'), async (req: Request, res: Response) => {
    const { id } = idParamSchema.parse(req.params);
    sendOk(res, serializeMeeting(await findMeeting(prisma, req, id)));
  });

  router.post('/', requirePermission(SECTION.meetings, 'create'), async (req: Request, res: Response) => {
    const body = createSchema.parse(req.body);
    if (isOwnScope(req)) throw forbidden('The record is outside your data scope', 'OUT_OF_SCOPE');
    const startTime = body.start_time ? toDbTime(body.start_time) : null;
    const endTime = body.end_time ? toDbTime(body.end_time) : null;
    assertTimes(startTime, endTime);
    assertRecurrence(body.recurrent ?? false, body.day_of_week ?? null);
    const meeting = await prisma.$transaction(async (tx) => {
      if (body.project_id != null) await findOpenProject(tx, body.project_id);
      await assertResourcesExist(tx, body.resource_ids ?? []);
      return tx.meeting.create({
        data: {
          projectId: body.project_id ?? null,
          title: body.title,
          date: toDbDate(body.date),
          startTime,
          endTime,
          recurrent: body.recurrent ?? false,
          dayOfWeek: body.day_of_week ?? null,
          agenda: body.agenda ?? null,
          minutes: body.minutes ?? null,
          notes: body.notes ?? null,
          participants: { create: [...new Set(body.resource_ids ?? [])].map((resourceId) => ({ resourceId })) },
        },
        include,
      });
    });
    sendOk(res, serializeMeeting(meeting), 201);
  });

  router.put('/:id', requirePermission(SECTION.meetings, 'update'), async (req: Request, res: Response) => {
    const { id } = idParamSchema.parse(req.params);
    const body = updateSchema.parse(req.body);
    const meeting = await prisma.$transaction(async (tx) => {
      const current = await findMeeting(tx, req, id);
      // Sia il progetto attuale sia quello di destinazione devono essere aperti
      if (current.projectId !== null) await findOpenProject(tx, current.projectId);
      if (body.project_id != null && body.project_id !== current.projectId) await findOpenProject(tx, body.project_id);
      const startTime = body.start_time !== undefined ? (body.start_time ? toDbTime(body.start_time) : null) : current.startTime;
      const endTime = body.end_time !== undefined ? (body.end_time ? toDbTime(body.end_time) : null) : current.endTime;
      assertTimes(startTime, endTime);
      const recurrent = body.recurrent ?? current.recurrent;
      assertRecurrence(recurrent, body.day_of_week !== undefined ? body.day_of_week : current.dayOfWeek);
      if (body.resource_ids !== undefined) {
        await assertResourcesExist(tx, body.resource_ids);
        await tx.meetingResource.deleteMany({ where: { meetingId: id } });
        await tx.meetingResource.createMany({
          data: [...new Set(body.resource_ids)].map((resourceId) => ({ meetingId: id, resourceId })),
        });
      }
      return tx.meeting.update({
        where: { id },
        data: {
          projectId: body.project_id,
          title: body.title,
          date: body.date !== undefined ? toDbDate(body.date) : undefined,
          startTime: body.start_time !== undefined ? startTime : undefined,
          endTime: body.end_time !== undefined ? endTime : undefined,
          recurrent: body.recurrent,
          // Una riunione non più ricorrente perde il giorno della settimana
          dayOfWeek: !recurrent ? null : body.day_of_week,
          agenda: body.agenda,
          minutes: body.minutes,
          notes: body.notes,
        },
        include,
      });
    });
    sendOk(res, serializeMeeting(meeting));
  });

  router.delete('/:id', requirePermission(SECTION.meetings, 'delete'), async (req: Request, res: Response) => {
    const { id } = idParamSchema.parse(req.params);
    await prisma.$transaction(async (tx) => {
      const current = await findMeeting(tx, req, id);
      if (current.projectId !== null) await findOpenProject(tx, current.projectId);
      await tx.meeting.delete({ where: { id } });
    });
    sendOk(res, { deleted: true });
  });

  return router;
}
