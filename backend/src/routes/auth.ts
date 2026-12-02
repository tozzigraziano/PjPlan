import { Router, type CookieOptions, type Request, type Response } from 'express';
import type { User } from '@prisma/client';
import { z } from 'zod';
import { isCookieSecure } from '../config/env';
import type { AppDeps } from '../deps';
import { AppError, badRequest, unauthorized } from '../lib/errors';
import { hasReachedLimit, isLocked, lockExpiry } from '../lib/lock';
import { hashPassword, passwordSchema, verifyPassword } from '../lib/password';
import { sendOk } from '../lib/response';
import { serializePermission, serializeUser } from '../lib/serializers';
import { durationToSeconds } from '../lib/duration';
import {
  generateRefreshToken,
  hashRefreshToken,
  refreshTokenExpiry,
  signAccessToken,
} from '../lib/tokens';
import { emailSchema } from '../lib/validate';
import { createAuthMiddleware } from '../middleware/auth';

export const REFRESH_COOKIE = 'refresh_token';
const REFRESH_COOKIE_PATH = '/api/v1/auth';

// Hash bcrypt (cost 12) di una password qualsiasi: serve a rendere uniforme il tempo di risposta per email sconosciute
const DUMMY_HASH = '$2b$12$e/G1lpMMWdwgWPLIbijad.Vta5IyTAb.ezCObITqixX02RwNAenfC';

const loginSchema = z.strictObject({
  email: emailSchema,
  password: z.string().min(1).max(200),
});

const changePasswordSchema = z
  .strictObject({
    current_password: z.string().min(1).max(200),
    new_password: passwordSchema,
  })
  .refine((body) => body.current_password !== body.new_password, {
    path: ['new_password'],
    message: 'New password must be different from the current one',
  });

export function createAuthRouter(deps: AppDeps): Router {
  const { env, prisma } = deps;
  const router = Router();
  const { authenticate } = createAuthMiddleware(deps);

  const baseCookie = (): CookieOptions => ({
    httpOnly: true,
    secure: isCookieSecure(env),
    sameSite: 'strict',
    path: REFRESH_COOKIE_PATH,
  });

  const clearRefreshCookie = (res: Response): void => {
    res.clearCookie(REFRESH_COOKIE, baseCookie());
  };

  const issueSession = async (res: Response, user: Pick<User, 'id' | 'role'>) => {
    const token = generateRefreshToken();
    await prisma.refreshToken.create({
      data: { userId: user.id, tokenHash: hashRefreshToken(env, token), expiresAt: refreshTokenExpiry(env) },
    });
    res.cookie(REFRESH_COOKIE, token, { ...baseCookie(), maxAge: durationToSeconds(env.JWT_REFRESH_TTL) * 1000 });
    return signAccessToken(env, user);
  };

  const lockedError = (user: Pick<User, 'lockedUntil'>, now: Date): AppError => {
    const retryAfter = Math.max(1, Math.ceil(((user.lockedUntil?.getTime() ?? now.getTime()) - now.getTime()) / 1000));
    return new AppError(429, 'ACCOUNT_LOCKED', 'Too many failed attempts. Try again later.', {
      'Retry-After': String(retryAfter),
    });
  };

  // Conteggio atomico dei tentativi falliti; un blocco scaduto azzera prima il contatore
  const registerFailure = async (userId: number, now: Date): Promise<void> => {
    await prisma.user.updateMany({
      where: { id: userId, lockedUntil: { lte: now } },
      data: { failedAttempts: 0, lockedUntil: null },
    });
    const updated = await prisma.user.update({
      where: { id: userId },
      data: { failedAttempts: { increment: 1 } },
    });
    if (hasReachedLimit(updated.failedAttempts, env.LOGIN_MAX_ATTEMPTS)) {
      await prisma.user.update({
        where: { id: userId },
        data: { lockedUntil: lockExpiry(now, env.LOGIN_LOCK_MINUTES) },
      });
    }
  };

  const revokeAllTokens = (userId: number) =>
    prisma.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });

  router.post('/login', async (req: Request, res: Response) => {
    const { email, password } = loginSchema.parse(req.body);
    const now = new Date();
    const invalid = (): AppError => unauthorized('Invalid email or password', 'INVALID_CREDENTIALS');

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      await verifyPassword(password, DUMMY_HASH);
      throw invalid();
    }
    if (isLocked(user, now)) throw lockedError(user, now);

    const passwordOk = await verifyPassword(password, user.passwordHash);
    if (!passwordOk) {
      await registerFailure(user.id, now);
      throw invalid();
    }
    if (!user.isActive) throw invalid();

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: { failedAttempts: 0, lockedUntil: null, lastLogin: now },
    });
    const accessToken = await issueSession(res, updated);
    sendOk(res, { access_token: accessToken, user: serializeUser(updated) });
  });

  router.post('/refresh', async (req: Request, res: Response) => {
    const cookie = (req.cookies as Record<string, unknown> | undefined)?.[REFRESH_COOKIE];
    const invalid = (): AppError => {
      clearRefreshCookie(res);
      return unauthorized('Invalid refresh token', 'INVALID_REFRESH_TOKEN');
    };
    if (typeof cookie !== 'string' || cookie.length === 0) throw invalid();

    const now = new Date();
    const stored = await prisma.refreshToken.findUnique({
      where: { tokenHash: hashRefreshToken(env, cookie) },
      include: { user: true },
    });
    if (!stored) throw invalid();

    // Un token già ruotato/revocato che ricompare indica un possibile furto: si revocano tutte le sessioni
    if (stored.revokedAt) {
      await revokeAllTokens(stored.userId);
      throw invalid();
    }
    if (stored.expiresAt <= now || !stored.user.isActive) throw invalid();

    // Rotazione: la revoca condizionata garantisce che due refresh concorrenti non riescano entrambi
    const revoked = await prisma.refreshToken.updateMany({
      where: { id: stored.id, revokedAt: null },
      data: { revokedAt: now },
    });
    if (revoked.count !== 1) throw invalid();

    const accessToken = await issueSession(res, stored.user);
    sendOk(res, { access_token: accessToken });
  });

  router.post('/logout', async (req: Request, res: Response) => {
    const cookie = (req.cookies as Record<string, unknown> | undefined)?.[REFRESH_COOKIE];
    if (typeof cookie === 'string' && cookie.length > 0) {
      await prisma.refreshToken.updateMany({
        where: { tokenHash: hashRefreshToken(env, cookie), revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    clearRefreshCookie(res);
    sendOk(res, { logged_out: true });
  });

  router.get('/me', authenticate, async (req: Request, res: Response) => {
    const user = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.id } });
    sendOk(res, serializeUser(user));
  });

  // Permessi del ruolo dell'utente corrente (sola lettura): servono alla SPA per filtrare menu e azioni.
  // GET /permissions espone l'intera matrice ma richiede il permesso "permissions:read" (di norma solo admin).
  router.get('/me/permissions', authenticate, async (req: Request, res: Response) => {
    const rows = await prisma.rolePermission.findMany({
      where: { role: req.user!.role },
      orderBy: { resourceKey: 'asc' },
    });
    sendOk(res, rows.map(serializePermission));
  });

  router.put('/change-password', authenticate, async (req: Request, res: Response) => {
    const { current_password, new_password } = changePasswordSchema.parse(req.body);
    const now = new Date();
    const user = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.id } });
    if (isLocked(user, now)) throw lockedError(user, now);

    if (!(await verifyPassword(current_password, user.passwordHash))) {
      await registerFailure(user.id, now);
      throw badRequest('Current password is incorrect', 'INVALID_CURRENT_PASSWORD');
    }

    const passwordHash = await hashPassword(new_password, env.BCRYPT_COST);
    const [updated] = await prisma.$transaction([
      prisma.user.update({
        where: { id: user.id },
        data: { passwordHash, failedAttempts: 0, lockedUntil: null },
      }),
      revokeAllTokens(user.id),
    ]);
    // Tutte le sessioni precedenti sono revocate; la sessione corrente prosegue con una nuova coppia di token
    const accessToken = await issueSession(res, updated);
    sendOk(res, { access_token: accessToken });
  });

  return router;
}
