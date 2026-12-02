import { describe, expect, it } from 'vitest';
import { durationToSeconds } from '../src/lib/duration';
import { hasReachedLimit, isLocked, lockExpiry } from '../src/lib/lock';
import { MIN_BCRYPT_COST, hashPassword, passwordSchema, verifyPassword } from '../src/lib/password';
import { generateRefreshToken, hashRefreshToken, signAccessToken, verifyAccessToken } from '../src/lib/tokens';
import { isCookieSecure } from '../src/config/env';
import { testEnv } from './helpers';

describe('password hashing', () => {
  it('uses bcrypt with cost >= 12 even if a lower cost is requested', async () => {
    const hash = await hashPassword('Password123!', 4);
    expect(hash).toMatch(new RegExp(`^\\$2[aby]\\$${MIN_BCRYPT_COST}\\$`));
    expect(await verifyPassword('Password123!', hash)).toBe(true);
    expect(await verifyPassword('other', hash)).toBe(false);
  });

  it('enforces length limits', () => {
    expect(passwordSchema.safeParse('short').success).toBe(false);
    expect(passwordSchema.safeParse('a'.repeat(73)).success).toBe(false);
    expect(passwordSchema.safeParse('long-enough-1').success).toBe(true);
  });
});

describe('lock logic', () => {
  const now = new Date('2026-01-01T10:00:00Z');

  it('detects an active lock and an expired one', () => {
    expect(isLocked({ lockedUntil: null }, now)).toBe(false);
    expect(isLocked({ lockedUntil: new Date('2026-01-01T10:00:01Z') }, now)).toBe(true);
    expect(isLocked({ lockedUntil: new Date('2026-01-01T10:00:00Z') }, now)).toBe(false);
  });

  it('locks at the configured number of attempts for the configured minutes', () => {
    expect(hasReachedLimit(4, 5)).toBe(false);
    expect(hasReachedLimit(5, 5)).toBe(true);
    expect(lockExpiry(now, 15).toISOString()).toBe('2026-01-01T10:15:00.000Z');
  });
});

describe('tokens and env helpers', () => {
  const env = testEnv();

  it('signs and verifies access tokens, rejecting tampered ones', () => {
    const token = signAccessToken(env, { id: 7, role: 'admin' });
    expect(verifyAccessToken(env, token)).toMatchObject({ sub: 7, role: 'admin' });
    expect(verifyAccessToken(env, `${token}x`)).toBeNull();
    expect(verifyAccessToken(testEnv({ JWT_ACCESS_SECRET: 'another' }), token)).toBeNull();
  });

  it('hashes refresh tokens deterministically and never equal to the token', () => {
    const token = generateRefreshToken();
    expect(token).not.toBe(generateRefreshToken());
    expect(hashRefreshToken(env, token)).toBe(hashRefreshToken(env, token));
    expect(hashRefreshToken(env, token)).not.toBe(token);
  });

  it('parses durations', () => {
    expect(durationToSeconds('15m')).toBe(900);
    expect(durationToSeconds('7d')).toBe(604800);
    expect(() => durationToSeconds('abc')).toThrow();
  });

  it('sets the Secure cookie flag by default only in production', () => {
    expect(isCookieSecure({ NODE_ENV: 'production', COOKIE_SECURE: undefined })).toBe(true);
    expect(isCookieSecure({ NODE_ENV: 'development', COOKIE_SECURE: undefined })).toBe(false);
    expect(isCookieSecure({ NODE_ENV: 'development', COOKIE_SECURE: 'true' })).toBe(true);
  });
});
