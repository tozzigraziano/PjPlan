import { PrismaClient, type UserRole } from '@prisma/client';
import type { Express } from 'express';
import request from 'supertest';
import { loadEnv, type Env } from '../src/config/env';
import { createApp } from '../src/app';
import { hashPassword } from '../src/lib/password';
import { seedPermissions } from '../prisma/seed';

export const PASSWORD = 'Password123!';

export const USERS: Record<UserRole, string> = {
  admin: 'admin@test.local',
  project_manager: 'pm@test.local',
  department_manager: 'dm@test.local',
  resource: 'resource@test.local',
};

export function testEnv(overrides: Record<string, string> = {}): Env {
  return loadEnv({ ...process.env, ...overrides });
}

export const prisma = new PrismaClient();

export function buildApp(overrides: Record<string, string> = {}): Express {
  return createApp({ env: testEnv(overrides), prisma });
}

let cachedHash: Promise<string> | undefined;
function fixtureHash(): Promise<string> {
  cachedHash ??= hashPassword(PASSWORD, 12);
  return cachedHash;
}

/** Svuota il DB, ricarica i permessi di default del seed e crea un utente per ruolo (password PASSWORD). */
export async function resetDb(): Promise<void> {
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "refresh_tokens", "users", "role_permissions", "resources", "resource_types" RESTART IDENTITY CASCADE',
  );
  await seedPermissions(prisma);
  const passwordHash = await fixtureHash();
  await prisma.user.createMany({
    data: (Object.entries(USERS) as [UserRole, string][]).map(([role, email]) => ({ email, passwordHash, role })),
  });
}

export interface Session {
  accessToken: string;
  refreshToken: string;
  auth: { Authorization: string };
}

export function cookieValue(setCookie: string[] | string | undefined, name: string): string | undefined {
  const list = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
  const line = list.find((c) => c.startsWith(`${name}=`));
  return line?.split(';')[0].slice(name.length + 1);
}

export async function login(app: Express, email: string, password = PASSWORD): Promise<Session> {
  const res = await request(app).post('/api/v1/auth/login').send({ email, password });
  if (res.status !== 200) throw new Error(`login failed: ${res.status} ${JSON.stringify(res.body)}`);
  const accessToken = res.body.data.access_token as string;
  const refreshToken = cookieValue(res.headers['set-cookie'], 'refresh_token');
  if (!refreshToken) throw new Error('refresh cookie missing');
  return { accessToken, refreshToken, auth: { Authorization: `Bearer ${accessToken}` } };
}

export const loginAs = (app: Express, role: UserRole): Promise<Session> => login(app, USERS[role]);
