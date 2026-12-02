import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import type { AppDeps } from '../deps';
import { conflict, notFound } from '../lib/errors';
import { ROLES, SECTION, resourceTypeKey } from '../lib/permissions';
import { sendOk } from '../lib/response';
import { serializeResourceType } from '../lib/serializers';
import { idParamSchema } from '../lib/validate';
import { createAuthMiddleware } from '../middleware/auth';

const nameSchema = z.string().trim().min(1).max(100);
const colorSchema = z.string().trim().min(1).max(30).nullable();
const descriptionSchema = z.string().trim().max(1000).nullable();

const createSchema = z.strictObject({
  name: nameSchema,
  color: colorSchema.optional(),
  description: descriptionSchema.optional(),
});

const updateSchema = z.strictObject({
  name: nameSchema.optional(),
  color: colorSchema.optional(),
  description: descriptionSchema.optional(),
});

export function createResourceTypesRouter(deps: AppDeps): Router {
  const { prisma } = deps;
  const router = Router();
  const { authenticate, requirePermission } = createAuthMiddleware(deps);

  router.use(authenticate);

  router.get('/', requirePermission(SECTION.resourceTypes, 'read'), async (_req: Request, res: Response) => {
    const types = await prisma.resourceType.findMany({ orderBy: { id: 'asc' } });
    sendOk(res, types.map(serializeResourceType));
  });

  router.get('/:id', requirePermission(SECTION.resourceTypes, 'read'), async (req: Request, res: Response) => {
    const { id } = idParamSchema.parse(req.params);
    const type = await prisma.resourceType.findUnique({ where: { id } });
    if (!type) throw notFound('Resource type not found');
    sendOk(res, serializeResourceType(type));
  });

  // La creazione rende subito configurabile il permesso `resource_type:<id>` per ogni ruolo (righe tutte false)
  router.post('/', requirePermission(SECTION.resourceTypes, 'create'), async (req: Request, res: Response) => {
    const body = createSchema.parse(req.body);
    const type = await prisma.$transaction(async (tx) => {
      const created = await tx.resourceType.create({
        data: { name: body.name, color: body.color ?? null, description: body.description ?? null },
      });
      await tx.rolePermission.createMany({
        data: ROLES.map((role) => ({ role, resourceKey: resourceTypeKey(created.id) })),
        skipDuplicates: true,
      });
      return created;
    });
    sendOk(res, serializeResourceType(type), 201);
  });

  router.put('/:id', requirePermission(SECTION.resourceTypes, 'update'), async (req: Request, res: Response) => {
    const { id } = idParamSchema.parse(req.params);
    const body = updateSchema.parse(req.body);
    const type = await prisma.resourceType.update({
      where: { id },
      data: { name: body.name, color: body.color, description: body.description },
    });
    sendOk(res, serializeResourceType(type));
  });

  router.delete('/:id', requirePermission(SECTION.resourceTypes, 'delete'), async (req: Request, res: Response) => {
    const { id } = idParamSchema.parse(req.params);
    await prisma.$transaction(async (tx) => {
      const type = await tx.resourceType.findUnique({ where: { id }, select: { id: true } });
      if (!type) throw notFound('Resource type not found');
      const inUse = await tx.resource.count({ where: { resourceTypeId: id } });
      if (inUse > 0) {
        throw conflict('Resource type is referenced by existing resources', 'RESOURCE_TYPE_IN_USE');
      }
      await tx.rolePermission.deleteMany({ where: { resourceKey: resourceTypeKey(id) } });
      await tx.resourceType.delete({ where: { id } });
    });
    sendOk(res, { deleted: true });
  });

  return router;
}
