import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma, PASSWORD, USERS, buildApp, loginAs, login, resetDb } from './helpers';

const app = buildApp();

beforeEach(resetDb);
afterAll(() => prisma.$disconnect());

describe('authorization on /users', () => {
  it('returns 401 when unauthenticated', async () => {
    const res = await request(app).get('/api/v1/users');
    expect(res.status).toBe(401);
    expect(res.body.data).toBeNull();
  });

  it.each(['project_manager', 'department_manager', 'resource'] as const)('returns 403 for %s', async (role) => {
    const { auth } = await loginAs(app, role);
    const res = await request(app).get('/api/v1/users').set(auth);
    expect(res.status).toBe(403);
    expect(res.body).toEqual({ data: null, error: { message: expect.any(String), code: 'FORBIDDEN' } });
    expect((await request(app).post('/api/v1/users').set(auth).send({})).status).toBe(403);
    expect((await request(app).delete('/api/v1/users/1').set(auth)).status).toBe(403);
  });
});

describe('admin CRUD on /users', () => {
  it('lists users without password hashes', async () => {
    const { auth } = await loginAs(app, 'admin');
    const res = await request(app).get('/api/v1/users').set(auth);
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(4);
    expect(JSON.stringify(res.body)).not.toMatch(/password/i);
  });

  it('creates, reads, updates and deletes a user', async () => {
    const { auth } = await loginAs(app, 'admin');

    const created = await request(app)
      .post('/api/v1/users')
      .set(auth)
      .send({ email: 'New.User@Test.local', password: 'Sup3r-secret!', role: 'resource' });
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({ email: 'new.user@test.local', role: 'resource', is_active: true });
    expect(JSON.stringify(created.body)).not.toMatch(/password/i);
    const id = created.body.data.id as number;

    // il nuovo utente può accedere con la password scelta dall'admin
    expect((await login(app, 'new.user@test.local', 'Sup3r-secret!')).accessToken).toBeTruthy();

    const read = await request(app).get(`/api/v1/users/${id}`).set(auth);
    expect(read.status).toBe(200);
    expect(read.body.data.email).toBe('new.user@test.local');

    const updated = await request(app)
      .put(`/api/v1/users/${id}`)
      .set(auth)
      .send({ role: 'department_manager', is_active: false });
    expect(updated.status).toBe(200);
    expect(updated.body.data).toMatchObject({ role: 'department_manager', is_active: false });
    // la disattivazione revoca i refresh token
    expect(await prisma.refreshToken.count({ where: { userId: id, revokedAt: null } })).toBe(0);

    const removed = await request(app).delete(`/api/v1/users/${id}`).set(auth);
    expect(removed.status).toBe(200);
    expect((await request(app).get(`/api/v1/users/${id}`).set(auth)).status).toBe(404);
  });

  it('validates input and rejects duplicate emails and unknown fields', async () => {
    const { auth } = await loginAs(app, 'admin');
    const invalid = await request(app).post('/api/v1/users').set(auth).send({ email: 'x', password: '1', role: 'boss' });
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.code).toBe('VALIDATION_ERROR');

    const duplicate = await request(app)
      .post('/api/v1/users')
      .set(auth)
      .send({ email: USERS.resource, password: PASSWORD, role: 'resource' });
    expect(duplicate.status).toBe(409);

    const extra = await request(app)
      .put(`/api/v1/users/2`)
      .set(auth)
      .send({ password: 'cannot-set-here-1' });
    expect(extra.status).toBe(400);

    expect((await request(app).get('/api/v1/users/abc').set(auth)).status).toBe(400);
    expect((await request(app).get('/api/v1/users/9999').set(auth)).status).toBe(404);
  });

  it('refuses a resource_id that does not exist', async () => {
    const { auth } = await loginAs(app, 'admin');
    const res = await request(app)
      .post('/api/v1/users')
      .set(auth)
      .send({ email: 'linked@test.local', password: PASSWORD, role: 'resource', resource_id: 999 });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_RESOURCE');
  });

  it('does not allow deleting or deactivating yourself', async () => {
    const { auth } = await loginAs(app, 'admin');
    const me = await prisma.user.findUniqueOrThrow({ where: { email: USERS.admin } });
    const del = await request(app).delete(`/api/v1/users/${me.id}`).set(auth);
    expect(del.status).toBe(409);
    expect(del.body.error.code).toBe('SELF_OPERATION_FORBIDDEN');
    const deactivate = await request(app).put(`/api/v1/users/${me.id}`).set(auth).send({ is_active: false });
    expect(deactivate.status).toBe(409);
  });

  it('does not allow removing the last active admin', async () => {
    const { auth } = await loginAs(app, 'admin');
    const first = await prisma.user.findUniqueOrThrow({ where: { email: USERS.admin } });
    const second = await prisma.user.create({
      data: { email: 'admin2@test.local', passwordHash: 'x', role: 'admin' },
    });

    // con due admin attivi il secondo può essere declassato
    expect((await request(app).put(`/api/v1/users/${second.id}`).set(auth).send({ role: 'resource' })).status).toBe(200);

    // ora il chiamante è l'unico admin attivo e non può perdere il ruolo
    const demote = await request(app).put(`/api/v1/users/${first.id}`).set(auth).send({ role: 'resource' });
    expect(demote.status).toBe(409);
    expect(demote.body.error.code).toBe('LAST_ADMIN');
  });

  it('blocks deleting the last active admin when done by another admin-capable role', async () => {
    // il project_manager ottiene il permesso di eliminare utenti: l'unico admin attivo resta comunque protetto
    await prisma.rolePermission.updateMany({
      where: { role: 'project_manager', resourceKey: 'users' },
      data: { canDelete: true },
    });
    const { auth } = await loginAs(app, 'project_manager');
    const admin = await prisma.user.findUniqueOrThrow({ where: { email: USERS.admin } });
    const res = await request(app).delete(`/api/v1/users/${admin.id}`).set(auth);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('LAST_ADMIN');
  });
});

describe('POST /users/:id/reset-password', () => {
  it('lets the admin reset a password, unlocks the account and revokes sessions', async () => {
    const victim = await loginAs(app, 'resource');
    const { auth } = await loginAs(app, 'admin');
    const target = await prisma.user.findUniqueOrThrow({ where: { email: USERS.resource } });
    await prisma.user.update({
      where: { id: target.id },
      data: { failedAttempts: 5, lockedUntil: new Date(Date.now() + 600_000) },
    });

    const res = await request(app)
      .post(`/api/v1/users/${target.id}/reset-password`)
      .set(auth)
      .send({ new_password: 'Reset-pass-789' });
    expect(res.status).toBe(200);

    expect((await login(app, USERS.resource, 'Reset-pass-789')).accessToken).toBeTruthy();
    const refresh = await request(app).post('/api/v1/auth/refresh').set('Cookie', `refresh_token=${victim.refreshToken}`);
    expect(refresh.status).toBe(401);
  });

  it('is forbidden to non-authorized roles, 404 for unknown users and validates the password', async () => {
    const target = await prisma.user.findUniqueOrThrow({ where: { email: USERS.resource } });
    const pm = await loginAs(app, 'project_manager');
    expect(
      (await request(app).post(`/api/v1/users/${target.id}/reset-password`).set(pm.auth).send({ new_password: 'Reset-pass-789' }))
        .status,
    ).toBe(403);

    const { auth } = await loginAs(app, 'admin');
    expect(
      (await request(app).post('/api/v1/users/9999/reset-password').set(auth).send({ new_password: 'Reset-pass-789' })).status,
    ).toBe(404);
    expect((await request(app).post(`/api/v1/users/${target.id}/reset-password`).set(auth).send({ new_password: '1' })).status).toBe(400);
  });
});
