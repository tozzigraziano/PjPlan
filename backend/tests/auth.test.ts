import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma, PASSWORD, USERS, buildApp, cookieValue, login, resetDb } from './helpers';

const app = buildApp();
const api = '/api/v1/auth';

beforeEach(resetDb);
afterAll(() => prisma.$disconnect());

describe('POST /auth/login', () => {
  it('logs in, returns an access token and sets the refresh cookie', async () => {
    const res = await request(app).post(`${api}/login`).send({ email: USERS.admin, password: PASSWORD });
    expect(res.status).toBe(200);
    expect(res.body.error).toBeNull();
    expect(res.body.data.access_token).toEqual(expect.any(String));
    expect(res.body.data.user).toMatchObject({ email: USERS.admin, role: 'admin' });
    expect(res.body.data.user).not.toHaveProperty('password_hash');
    expect(res.body.data.user).not.toHaveProperty('passwordHash');
    expect(cookieValue(res.headers['set-cookie'], 'refresh_token')).toBeTruthy();

    const user = await prisma.user.findUniqueOrThrow({ where: { email: USERS.admin } });
    expect(user.lastLogin).not.toBeNull();
  });

  it('is case-insensitive on the email', async () => {
    const res = await request(app).post(`${api}/login`).send({ email: USERS.admin.toUpperCase(), password: PASSWORD });
    expect(res.status).toBe(200);
  });

  it('stores only a hash of the refresh token', async () => {
    const session = await login(app, USERS.admin);
    const rows = await prisma.refreshToken.findMany();
    expect(rows).toHaveLength(1);
    expect(rows[0].tokenHash).not.toBe(session.refreshToken);
    expect(rows[0].tokenHash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('rejects a wrong password with a generic error', async () => {
    const wrong = await request(app).post(`${api}/login`).send({ email: USERS.admin, password: 'nope-nope' });
    const unknown = await request(app).post(`${api}/login`).send({ email: 'ghost@test.local', password: 'nope-nope' });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body).toEqual({
      data: null,
      error: { message: 'Invalid email or password', code: 'INVALID_CREDENTIALS' },
    });
    expect(unknown.body).toEqual(wrong.body);
  });

  it('rejects inactive users with the same generic error', async () => {
    await prisma.user.update({ where: { email: USERS.resource }, data: { isActive: false } });
    const res = await request(app).post(`${api}/login`).send({ email: USERS.resource, password: PASSWORD });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('validates the body with Zod', async () => {
    const res = await request(app).post(`${api}/login`).send({ email: 'not-an-email' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('locks the account after 5 failed attempts, even with the correct password', async () => {
    for (let i = 0; i < 5; i += 1) {
      const res = await request(app).post(`${api}/login`).send({ email: USERS.admin, password: 'wrong-password' });
      expect(res.status).toBe(401);
    }
    const user = await prisma.user.findUniqueOrThrow({ where: { email: USERS.admin } });
    expect(user.failedAttempts).toBe(5);
    expect(user.lockedUntil!.getTime()).toBeGreaterThan(Date.now());

    const locked = await request(app).post(`${api}/login`).send({ email: USERS.admin, password: PASSWORD });
    expect(locked.status).toBe(429);
    expect(locked.body.error.code).toBe('ACCOUNT_LOCKED');
    expect(Number(locked.headers['retry-after'])).toBeGreaterThan(0);
    expect(locked.body.data).toBeNull();
  });

  it('allows login again once the lock expired and resets the counters', async () => {
    await prisma.user.update({
      where: { email: USERS.admin },
      data: { failedAttempts: 5, lockedUntil: new Date(Date.now() - 1000) },
    });
    const res = await request(app).post(`${api}/login`).send({ email: USERS.admin, password: PASSWORD });
    expect(res.status).toBe(200);
    const user = await prisma.user.findUniqueOrThrow({ where: { email: USERS.admin } });
    expect(user.failedAttempts).toBe(0);
    expect(user.lockedUntil).toBeNull();
  });

  it('resets the failed attempts counter after a successful login', async () => {
    await request(app).post(`${api}/login`).send({ email: USERS.admin, password: 'wrong-password' });
    await request(app).post(`${api}/login`).send({ email: USERS.admin, password: 'wrong-password' });
    await login(app, USERS.admin);
    const user = await prisma.user.findUniqueOrThrow({ where: { email: USERS.admin } });
    expect(user.failedAttempts).toBe(0);
  });
});

describe('refresh cookie flags', () => {
  const flags = async (overrides: Record<string, string>) => {
    const res = await request(buildApp(overrides))
      .post(`${api}/login`)
      .send({ email: USERS.admin, password: PASSWORD });
    const line = (res.headers['set-cookie'] as unknown as string[]).find((c) => c.startsWith('refresh_token='))!;
    return line;
  };

  it('is httpOnly and SameSite=Strict', async () => {
    const line = await flags({});
    expect(line).toMatch(/HttpOnly/i);
    expect(line).toMatch(/SameSite=Strict/i);
    expect(line).toMatch(/Path=\/api\/v1\/auth/);
    expect(line).not.toMatch(/Secure/i);
  });

  it('is also Secure in production', async () => {
    const line = await flags({ NODE_ENV: 'production' });
    expect(line).toMatch(/HttpOnly/i);
    expect(line).toMatch(/Secure/i);
    expect(line).toMatch(/SameSite=Strict/i);
  });
});

describe('POST /auth/refresh', () => {
  it('rotates the refresh token and rejects the old one', async () => {
    const session = await login(app, USERS.admin);

    const first = await request(app).post(`${api}/refresh`).set('Cookie', `refresh_token=${session.refreshToken}`);
    expect(first.status).toBe(200);
    expect(first.body.data.access_token).toEqual(expect.any(String));
    const rotated = cookieValue(first.headers['set-cookie'], 'refresh_token');
    expect(rotated).toBeTruthy();
    expect(rotated).not.toBe(session.refreshToken);

    const reuse = await request(app).post(`${api}/refresh`).set('Cookie', `refresh_token=${session.refreshToken}`);
    expect(reuse.status).toBe(401);
    expect(reuse.body.error.code).toBe('INVALID_REFRESH_TOKEN');

    // il riuso di un token già ruotato revoca anche quello nuovo
    const afterReuse = await request(app).post(`${api}/refresh`).set('Cookie', `refresh_token=${rotated}`);
    expect(afterReuse.status).toBe(401);
  });

  it('issues a working access token', async () => {
    const session = await login(app, USERS.admin);
    const res = await request(app).post(`${api}/refresh`).set('Cookie', `refresh_token=${session.refreshToken}`);
    const me = await request(app).get(`${api}/me`).set('Authorization', `Bearer ${res.body.data.access_token}`);
    expect(me.status).toBe(200);
  });

  it('rejects a missing, unknown or expired refresh token', async () => {
    expect((await request(app).post(`${api}/refresh`)).status).toBe(401);
    expect((await request(app).post(`${api}/refresh`).set('Cookie', 'refresh_token=garbage')).status).toBe(401);

    const session = await login(app, USERS.admin);
    await prisma.refreshToken.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
    const res = await request(app).post(`${api}/refresh`).set('Cookie', `refresh_token=${session.refreshToken}`);
    expect(res.status).toBe(401);
  });

  it('rejects the refresh of a deactivated user', async () => {
    const session = await login(app, USERS.resource);
    await prisma.user.update({ where: { email: USERS.resource }, data: { isActive: false } });
    const res = await request(app).post(`${api}/refresh`).set('Cookie', `refresh_token=${session.refreshToken}`);
    expect(res.status).toBe(401);
  });
});

describe('POST /auth/logout', () => {
  it('revokes the refresh token and clears the cookie', async () => {
    const session = await login(app, USERS.admin);
    const res = await request(app).post(`${api}/logout`).set('Cookie', `refresh_token=${session.refreshToken}`);
    expect(res.status).toBe(200);
    expect(res.body.error).toBeNull();
    const cleared = (res.headers['set-cookie'] as unknown as string[]).find((c) => c.startsWith('refresh_token='))!;
    expect(cleared).toMatch(/refresh_token=;/);
    expect(cleared).toMatch(/Expires=Thu, 01 Jan 1970/);

    const refresh = await request(app).post(`${api}/refresh`).set('Cookie', `refresh_token=${session.refreshToken}`);
    expect(refresh.status).toBe(401);
    const rows = await prisma.refreshToken.findMany();
    expect(rows.every((row) => row.revokedAt !== null)).toBe(true);
  });

  it('is idempotent without a cookie', async () => {
    const res = await request(app).post(`${api}/logout`);
    expect(res.status).toBe(200);
  });
});

describe('GET /auth/me', () => {
  it('returns the current user without the password hash', async () => {
    const session = await login(app, USERS.project_manager);
    const res = await request(app).get(`${api}/me`).set(session.auth);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ email: USERS.project_manager, role: 'project_manager' });
    expect(JSON.stringify(res.body)).not.toMatch(/password/i);
  });

  it('returns 401 without or with an invalid token', async () => {
    const none = await request(app).get(`${api}/me`);
    expect(none.status).toBe(401);
    expect(none.body).toEqual({ data: null, error: { message: expect.any(String), code: 'INVALID_TOKEN' } });
    expect((await request(app).get(`${api}/me`).set('Authorization', 'Bearer abc.def.ghi')).status).toBe(401);
  });

  it('returns 401 once the user is deactivated', async () => {
    const session = await login(app, USERS.resource);
    await prisma.user.update({ where: { email: USERS.resource }, data: { isActive: false } });
    expect((await request(app).get(`${api}/me`).set(session.auth)).status).toBe(401);
  });
});

describe('GET /auth/me/permissions', () => {
  it("returns only the current role's permission rows, without requiring permissions:read", async () => {
    const session = await login(app, USERS.resource);
    const res = await request(app).get(`${api}/me/permissions`).set(session.auth);
    expect(res.status).toBe(200);
    const rows = res.body.data as { role: string; resource_key: string; can_read: boolean; data_scope: string | null }[];
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((row) => row.role === 'resource')).toBe(true);
    expect(rows.find((row) => row.resource_key === 'time_logs')).toMatchObject({
      can_read: true,
      can_create: true,
      can_delete: false,
      data_scope: 'own',
    });
    expect(rows.find((row) => row.resource_key === 'users')).toMatchObject({ can_read: false });
    // la matrice completa resta riservata
    expect((await request(app).get('/api/v1/permissions').set(session.auth)).status).toBe(403);
  });

  it('reflects permission changes immediately and requires authentication', async () => {
    const session = await login(app, USERS.resource);
    await prisma.rolePermission.update({
      where: { role_resourceKey: { role: 'resource', resourceKey: 'clients' } },
      data: { canRead: true },
    });
    const res = await request(app).get(`${api}/me/permissions`).set(session.auth);
    expect(res.body.data.find((row: { resource_key: string }) => row.resource_key === 'clients').can_read).toBe(true);
    expect((await request(app).get(`${api}/me/permissions`)).status).toBe(401);
  });
});

describe('PUT /auth/change-password', () => {
  const newPassword = 'Another-Pass-456';

  it('changes the password, revokes old sessions and keeps the current one', async () => {
    const other = await login(app, USERS.admin);
    const session = await login(app, USERS.admin);

    const res = await request(app)
      .put(`${api}/change-password`)
      .set(session.auth)
      .send({ current_password: PASSWORD, new_password: newPassword });
    expect(res.status).toBe(200);
    expect(res.body.data.access_token).toEqual(expect.any(String));

    expect((await request(app).post(`${api}/login`).send({ email: USERS.admin, password: PASSWORD })).status).toBe(401);
    expect((await request(app).post(`${api}/login`).send({ email: USERS.admin, password: newPassword })).status).toBe(200);

    const newRefresh = cookieValue(res.headers['set-cookie'], 'refresh_token');
    expect((await request(app).post(`${api}/refresh`).set('Cookie', `refresh_token=${newRefresh}`)).status).toBe(200);
    const oldRefresh = await request(app).post(`${api}/refresh`).set('Cookie', `refresh_token=${other.refreshToken}`);
    expect(oldRefresh.status).toBe(401);
  });

  it('rejects a wrong current password', async () => {
    const session = await login(app, USERS.admin);
    const res = await request(app)
      .put(`${api}/change-password`)
      .set(session.auth)
      .send({ current_password: 'wrong-password', new_password: newPassword });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_CURRENT_PASSWORD');
  });

  it('rejects weak or unchanged new passwords and unauthenticated calls', async () => {
    const session = await login(app, USERS.admin);
    const weak = await request(app)
      .put(`${api}/change-password`)
      .set(session.auth)
      .send({ current_password: PASSWORD, new_password: 'short' });
    expect(weak.status).toBe(400);
    const same = await request(app)
      .put(`${api}/change-password`)
      .set(session.auth)
      .send({ current_password: PASSWORD, new_password: PASSWORD });
    expect(same.status).toBe(400);
    const anon = await request(app)
      .put(`${api}/change-password`)
      .send({ current_password: PASSWORD, new_password: newPassword });
    expect(anon.status).toBe(401);
  });
});
