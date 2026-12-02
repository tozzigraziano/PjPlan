import { Router, type Request, type Response } from 'express';
import { Prisma, type PrismaClient } from '@prisma/client';
import { UserRole } from '@prisma/client';
import { z } from 'zod';
import type { AppDeps } from '../deps';
import { badRequest, conflict, notFound } from '../lib/errors';
import { hashPassword, passwordSchema } from '../lib/password';
import { SECTION } from '../lib/permissions';
import { sendOk } from '../lib/response';
import { serializeUser } from '../lib/serializers';
import { emailSchema, idParamSchema } from '../lib/validate';
import { createAuthMiddleware } from '../middleware/auth';

const resourceIdSchema = z.number().int().positive().nullable();

const createUserSchema = z.strictObject({
  email: emailSchema,
  password: passwordSchema,
  role: z.enum(UserRole),
  resource_id: resourceIdSchema.optional(),
  is_active: z.boolean().optional(),
});

const updateUserSchema = z.strictObject({
  email: emailSchema.optional(),
  role: z.enum(UserRole).optional(),
  resource_id: resourceIdSchema.optional(),
  is_active: z.boolean().optional(),
});

const resetPasswordSchema = z.strictObject({ new_password: passwordSchema });

type Db = PrismaClient | Prisma.TransactionClient;

async function assertResourceExists(db: Db, resourceId: number | null | undefined): Promise<void> {
  if (resourceId == null) return;
  const resource = await db.resource.findUnique({ where: { id: resourceId }, select: { id: true } });
  if (!resource) throw badRequest('resource_id does not reference an existing resource', 'INVALID_RESOURCE');
}

// Non si può rimuovere l'ultimo admin attivo (eliminandolo, disattivandolo o cambiandone il ruolo)
async function assertNotLastActiveAdmin(db: Db, userId: number): Promise<void> {
  const others = await db.user.count({
    where: { role: UserRole.admin, isActive: true, id: { not: userId } },
  });
  if (others === 0) throw conflict('Cannot remove the last active admin', 'LAST_ADMIN');
}

export function createUsersRouter(deps: AppDeps): Router {
  const { env, prisma } = deps;
  const router = Router();
  const { authenticate, requirePermission } = createAuthMiddleware(deps);

  router.use(authenticate);

  router.get('/', requirePermission(SECTION.users, 'read'), async (_req: Request, res: Response) => {
    const users = await prisma.user.findMany({ orderBy: { id: 'asc' } });
    sendOk(res, users.map(serializeUser));
  });

  router.get('/:id', requirePermission(SECTION.users, 'read'), async (req: Request, res: Response) => {
    const { id } = idParamSchema.parse(req.params);
    const user = await prisma.user.findUnique({ where: { id } });
    if (!user) throw notFound('User not found');
    sendOk(res, serializeUser(user));
  });

  router.post('/', requirePermission(SECTION.users, 'create'), async (req: Request, res: Response) => {
    const body = createUserSchema.parse(req.body);
    await assertResourceExists(prisma, body.resource_id);
    const passwordHash = await hashPassword(body.password, env.BCRYPT_COST);
    const user = await prisma.user.create({
      data: {
        email: body.email,
        passwordHash,
        role: body.role,
        resourceId: body.resource_id ?? null,
        isActive: body.is_active ?? true,
      },
    });
    sendOk(res, serializeUser(user), 201);
  });

  router.put('/:id', requirePermission(SECTION.users, 'update'), async (req: Request, res: Response) => {
    const { id } = idParamSchema.parse(req.params);
    const body = updateUserSchema.parse(req.body);

    const updated = await prisma.$transaction(async (tx) => {
      const current = await tx.user.findUnique({ where: { id } });
      if (!current) throw notFound('User not found');

      if (body.is_active === false && current.id === req.user!.id) {
        throw conflict('You cannot deactivate your own account', 'SELF_OPERATION_FORBIDDEN');
      }
      const losesAdmin =
        current.role === UserRole.admin &&
        current.isActive &&
        ((body.role !== undefined && body.role !== UserRole.admin) || body.is_active === false);
      if (losesAdmin) await assertNotLastActiveAdmin(tx, id);
      await assertResourceExists(tx, body.resource_id);

      const user = await tx.user.update({
        where: { id },
        data: {
          email: body.email,
          role: body.role,
          resourceId: body.resource_id,
          isActive: body.is_active,
        },
      });
      if (body.is_active === false) {
        await tx.refreshToken.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } });
      }
      return user;
    });
    sendOk(res, serializeUser(updated));
  });

  router.delete('/:id', requirePermission(SECTION.users, 'delete'), async (req: Request, res: Response) => {
    const { id } = idParamSchema.parse(req.params);
    if (id === req.user!.id) {
      throw conflict('You cannot delete your own account', 'SELF_OPERATION_FORBIDDEN');
    }
    await prisma.$transaction(async (tx) => {
      const current = await tx.user.findUnique({ where: { id } });
      if (!current) throw notFound('User not found');
      if (current.role === UserRole.admin && current.isActive) await assertNotLastActiveAdmin(tx, id);
      await tx.user.delete({ where: { id } });
    });
    sendOk(res, { deleted: true });
  });

  // Reimposta la password, sblocca l'account e revoca tutte le sessioni dell'utente
  router.post(
    '/:id/reset-password',
    requirePermission(SECTION.users, 'update'),
    async (req: Request, res: Response) => {
      const { id } = idParamSchema.parse(req.params);
      const { new_password } = resetPasswordSchema.parse(req.body);
      const passwordHash = await hashPassword(new_password, env.BCRYPT_COST);
      await prisma.$transaction(async (tx) => {
        const current = await tx.user.findUnique({ where: { id }, select: { id: true } });
        if (!current) throw notFound('User not found');
        await tx.user.update({ where: { id }, data: { passwordHash, failedAttempts: 0, lockedUntil: null } });
        await tx.refreshToken.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } });
      });
      sendOk(res, { reset: true });
    },
  );

  return router;
}
