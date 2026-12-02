import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import type { AppDeps } from '../deps';
import { notFound } from '../lib/errors';
import { SECTION } from '../lib/permissions';
import { sendOk } from '../lib/response';
import { serializeProjectUpdate } from '../lib/serializers';
import { markdownSchema, nameSchema, paramIdSchema } from '../lib/validate';
import { createAuthMiddleware } from '../middleware/auth';
import { findOpenProject, findProject } from '../services/tasks';

const updateFields = { title: nameSchema, content: markdownSchema.optional() };
const createSchema = z.strictObject(updateFields);
const patchSchema = z.strictObject({ ...updateFields, title: nameSchema.optional() });

const projectParamsSchema = z.object({ projectId: paramIdSchema });
const childParamsSchema = z.object({ projectId: paramIdSchema, childId: paramIdSchema });

/** GET/POST/PUT/DELETE /projects/:projectId/updates (aggiornamenti di progetto, autore = utente corrente). */
export function createProjectUpdatesRouter(deps: AppDeps): Router {
  const { prisma } = deps;
  const router = Router({ mergeParams: true });
  const { authenticate, requirePermission } = createAuthMiddleware(deps);

  router.use(authenticate);

  router.get('/', requirePermission(SECTION.projectUpdates, 'read'), async (req: Request, res: Response) => {
    const { projectId } = projectParamsSchema.parse(req.params);
    await findProject(prisma, projectId);
    const updates = await prisma.projectUpdate.findMany({
      where: { projectId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
    sendOk(res, updates.map(serializeProjectUpdate));
  });

  router.get('/:childId', requirePermission(SECTION.projectUpdates, 'read'), async (req: Request, res: Response) => {
    const { projectId, childId } = childParamsSchema.parse(req.params);
    const update = await prisma.projectUpdate.findFirst({ where: { id: childId, projectId } });
    if (!update) throw notFound('Project update not found');
    sendOk(res, serializeProjectUpdate(update));
  });

  router.post('/', requirePermission(SECTION.projectUpdates, 'create'), async (req: Request, res: Response) => {
    const { projectId } = projectParamsSchema.parse(req.params);
    const body = createSchema.parse(req.body);
    const update = await prisma.$transaction(async (tx) => {
      await findOpenProject(tx, projectId);
      return tx.projectUpdate.create({
        data: { projectId, authorId: req.user!.id, title: body.title, content: body.content ?? null },
      });
    });
    sendOk(res, serializeProjectUpdate(update), 201);
  });

  router.put('/:childId', requirePermission(SECTION.projectUpdates, 'update'), async (req: Request, res: Response) => {
    const { projectId, childId } = childParamsSchema.parse(req.params);
    const body = patchSchema.parse(req.body);
    const update = await prisma.$transaction(async (tx) => {
      await findOpenProject(tx, projectId);
      const { count } = await tx.projectUpdate.updateMany({
        where: { id: childId, projectId },
        data: { title: body.title, content: body.content },
      });
      if (count === 0) throw notFound('Project update not found');
      return tx.projectUpdate.findUniqueOrThrow({ where: { id: childId } });
    });
    sendOk(res, serializeProjectUpdate(update));
  });

  router.delete(
    '/:childId',
    requirePermission(SECTION.projectUpdates, 'delete'),
    async (req: Request, res: Response) => {
      const { projectId, childId } = childParamsSchema.parse(req.params);
      await prisma.$transaction(async (tx) => {
        await findOpenProject(tx, projectId);
        const { count } = await tx.projectUpdate.deleteMany({ where: { id: childId, projectId } });
        if (count === 0) throw notFound('Project update not found');
      });
      sendOk(res, { deleted: true });
    },
  );

  return router;
}
