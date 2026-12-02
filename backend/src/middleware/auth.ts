import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { PrismaClient, UserRole } from '@prisma/client';
import type { Env } from '../config/env';
import { forbidden, unauthorized } from '../lib/errors';
import { ACTION_COLUMN, type PermissionAction } from '../lib/permissions';
import { verifyAccessToken } from '../lib/tokens';

export interface AuthUser {
  id: number;
  email: string;
  role: UserRole;
  resourceId: number | null;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export interface AuthMiddleware {
  authenticate: RequestHandler;
  requirePermission: (resourceKey: string, action: PermissionAction) => RequestHandler;
}

export function createAuthMiddleware(deps: { env: Env; prisma: PrismaClient }): AuthMiddleware {
  const { env, prisma } = deps;

  const authenticate: RequestHandler = async (req: Request, _res: Response, next: NextFunction) => {
    const header = req.headers.authorization;
    const match = header ? /^Bearer\s+(.+)$/i.exec(header) : null;
    const payload = match ? verifyAccessToken(env, match[1].trim()) : null;
    if (!payload) throw unauthorized('Invalid or missing access token', 'INVALID_TOKEN');

    // Ruolo e stato attivo sono riletti dal DB a ogni richiesta: disattivazioni e cambi di ruolo sono immediati
    const user = await prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user || !user.isActive) throw unauthorized('Invalid or missing access token', 'INVALID_TOKEN');

    req.user = { id: user.id, email: user.email, role: user.role, resourceId: user.resourceId };
    next();
  };

  // I permessi sono letti dal DB a ogni richiesta (nessuna cache): le modifiche a role_permissions sono immediate
  const requirePermission =
    (resourceKey: string, action: PermissionAction): RequestHandler =>
    async (req: Request, _res: Response, next: NextFunction) => {
      if (!req.user) throw unauthorized();
      const row = await prisma.rolePermission.findUnique({
        where: { role_resourceKey: { role: req.user.role, resourceKey } },
      });
      if (!row || !row[ACTION_COLUMN[action]]) throw forbidden();
      next();
    };

  return { authenticate, requirePermission };
}
