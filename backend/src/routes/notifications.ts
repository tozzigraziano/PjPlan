import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import type { AppDeps } from '../deps';
import { notFound } from '../lib/errors';
import { SECTION } from '../lib/permissions';
import { sendOk } from '../lib/response';
import { serializeNotification } from '../lib/serializers';
import { idParamSchema, queryBooleanSchema } from '../lib/validate';
import { createAuthMiddleware } from '../middleware/auth';

const listQuerySchema = z.object({
  unread: queryBooleanSchema.optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

/** Le notifiche sono sempre limitate all'utente corrente (nessun accesso alle notifiche altrui). */
export function createNotificationsRouter(deps: AppDeps): Router {
  const { prisma } = deps;
  const router = Router();
  const { authenticate, requirePermission } = createAuthMiddleware(deps);

  router.use(authenticate);

  // unread=true restituisce solo le non lette; ordine dalla più recente
  router.get('/', requirePermission(SECTION.notifications, 'read'), async (req: Request, res: Response) => {
    const query = listQuerySchema.parse(req.query);
    const notifications = await prisma.notification.findMany({
      where: { userId: req.user!.id, ...(query.unread ? { isRead: false } : {}) },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: query.limit,
      skip: query.offset,
    });
    sendOk(res, notifications.map(serializeNotification));
  });

  router.put('/read-all', requirePermission(SECTION.notifications, 'update'), async (req: Request, res: Response) => {
    const { count } = await prisma.notification.updateMany({
      where: { userId: req.user!.id, isRead: false },
      data: { isRead: true },
    });
    sendOk(res, { updated: count });
  });

  router.put('/:id/read', requirePermission(SECTION.notifications, 'update'), async (req: Request, res: Response) => {
    const { id } = idParamSchema.parse(req.params);
    const { count } = await prisma.notification.updateMany({
      where: { id, userId: req.user!.id },
      data: { isRead: true },
    });
    if (count === 0) throw notFound('Notification not found');
    sendOk(res, serializeNotification(await prisma.notification.findUniqueOrThrow({ where: { id } })));
  });

  return router;
}
