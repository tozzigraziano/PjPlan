import { createHmac, randomBytes } from 'node:crypto';
import jwt from 'jsonwebtoken';
import type { UserRole } from '@prisma/client';
import type { Env } from '../config/env';
import { durationToSeconds } from './duration';

export interface AccessTokenPayload {
  sub: number;
  role: UserRole;
}

export function signAccessToken(env: Env, user: { id: number; role: UserRole }): string {
  return jwt.sign({ role: user.role }, env.JWT_ACCESS_SECRET, {
    algorithm: 'HS256',
    subject: String(user.id),
    expiresIn: durationToSeconds(env.JWT_ACCESS_TTL),
  });
}

/** Restituisce il payload oppure null se il token è assente, scaduto o non valido. */
export function verifyAccessToken(env: Env, token: string): AccessTokenPayload | null {
  try {
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET, { algorithms: ['HS256'] });
    if (typeof decoded === 'string' || typeof decoded.sub !== 'string') return null;
    const sub = Number(decoded.sub);
    if (!Number.isInteger(sub)) return null;
    return { sub, role: decoded.role as UserRole };
  } catch {
    return null;
  }
}

/** Il refresh token è un valore opaco casuale; sul DB si conserva solo l'HMAC-SHA256. */
export function generateRefreshToken(): string {
  return randomBytes(48).toString('base64url');
}

export function hashRefreshToken(env: Env, token: string): string {
  return createHmac('sha256', env.JWT_REFRESH_SECRET).update(token).digest('hex');
}

export function refreshTokenExpiry(env: Env, now = new Date()): Date {
  return new Date(now.getTime() + durationToSeconds(env.JWT_REFRESH_TTL) * 1000);
}
