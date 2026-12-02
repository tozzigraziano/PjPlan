import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import type { AppDeps } from '../deps';
import { toDbDate } from '../lib/dates';
import { notFound } from '../lib/errors';
import { SECTION } from '../lib/permissions';
import { sendOk } from '../lib/response';
import { serializeIntervention } from '../lib/serializers';
import { dateSchema, hoursSchema, idSchema, paramIdSchema, textSchema } from '../lib/validate';
import { createAuthMiddleware } from '../middleware/auth';
import { assertResourceExists } from '../services/refs';
import { findOpenProject, findProject } from '../services/tasks';

const interventionFields = {
  resource_id: idSchema.nullable().optional(),
  date: dateSchema,
  description: z.string().trim().min(1).max(10_000),
  hours: hoursSchema.nullable().optional(),
  notes: textSchema(10_000).optional(),
};
const createSchema = z.strictObject(interventionFields);
const updateSchema = z.strictObject({ ...interventionFields, date: dateSchema.optional(), description: interventionFields.description.optional() });

const listQuerySchema = z.object({
  resource_id: paramIdSchema.optional(),
  from: dateSchema.optional(),
  to: dateSchema.optional(),
});
const projectParamsSchema = z.object({ projectId: paramIdSchema });
const childParamsSchema = z.object({ projectId: paramIdSchema, childId: paramIdSchema });

/** GET/POST/PUT/DELETE /projects/:projectId/interventions (elenco degli interventi eseguiti sul progetto). */
export function createInterventionsRouter(deps: AppDeps): Router {
  const { prisma } = deps;
  const router = Router({ mergeParams: true });
  const { authenticate, requirePermission } = createAuthMiddleware(deps);

  router.use(authenticate);

  router.get('/', requirePermission(SECTION.interventions, 'read'), async (req: Request, res: Response) => {
    const { projectId } = projectParamsSchema.parse(req.params);
    const query = listQuerySchema.parse(req.query);
    await findProject(prisma, projectId);
    const items = await prisma.projectIntervention.findMany({
      where: {
        projectId,
        resourceId: query.resource_id,
        date: { ...(query.from ? { gte: toDbDate(query.from) } : {}), ...(query.to ? { lte: toDbDate(query.to) } : {}) },
      },
      orderBy: [{ date: 'asc' }, { id: 'asc' }],
    });
    sendOk(res, items.map(serializeIntervention));
  });

  router.get('/:childId', requirePermission(SECTION.interventions, 'read'), async (req: Request, res: Response) => {
    const { projectId, childId } = childParamsSchema.parse(req.params);
    const item = await prisma.projectIntervention.findFirst({ where: { id: childId, projectId } });
    if (!item) throw notFound('Intervention not found');
    sendOk(res, serializeIntervention(item));
  });

  router.post('/', requirePermission(SECTION.interventions, 'create'), async (req: Request, res: Response) => {
    const { projectId } = projectParamsSchema.parse(req.params);
    const body = createSchema.parse(req.body);
    const item = await prisma.$transaction(async (tx) => {
      await findOpenProject(tx, projectId);
      if (body.resource_id != null) await assertResourceExists(tx, body.resource_id);
      return tx.projectIntervention.create({
        data: {
          projectId,
          resourceId: body.resource_id ?? null,
          date: toDbDate(body.date),
          description: body.description,
          hours: body.hours ?? null,
          notes: body.notes ?? null,
        },
      });
    });
    sendOk(res, serializeIntervention(item), 201);
  });

  router.put('/:childId', requirePermission(SECTION.interventions, 'update'), async (req: Request, res: Response) => {
    const { projectId, childId } = childParamsSchema.parse(req.params);
    const body = updateSchema.parse(req.body);
    const item = await prisma.$transaction(async (tx) => {
      await findOpenProject(tx, projectId);
      if (body.resource_id != null) await assertResourceExists(tx, body.resource_id);
      const { count } = await tx.projectIntervention.updateMany({
        where: { id: childId, projectId },
        data: {
          resourceId: body.resource_id,
          date: body.date !== undefined ? toDbDate(body.date) : undefined,
          description: body.description,
          hours: body.hours,
          notes: body.notes,
        },
      });
      if (count === 0) throw notFound('Intervention not found');
      return tx.projectIntervention.findUniqueOrThrow({ where: { id: childId } });
    });
    sendOk(res, serializeIntervention(item));
  });

  router.delete('/:childId', requirePermission(SECTION.interventions, 'delete'), async (req: Request, res: Response) => {
    const { projectId, childId } = childParamsSchema.parse(req.params);
    await prisma.$transaction(async (tx) => {
      await findOpenProject(tx, projectId);
      const { count } = await tx.projectIntervention.deleteMany({ where: { id: childId, projectId } });
      if (count === 0) throw notFound('Intervention not found');
    });
    sendOk(res, { deleted: true });
  });

  return router;
}
