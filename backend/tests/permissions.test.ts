import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma, buildApp, loginAs, resetDb } from './helpers';

const app = buildApp();
const ROLES = ['admin', 'project_manager', 'department_manager', 'resource'];

beforeEach(resetDb);
afterAll(() => prisma.$disconnect());

type Row = { role: string; resource_key: string; can_read: boolean; can_update: boolean };

describe('authorization on /permissions and /resource-types', () => {
  const endpoints = [
    ['GET', '/api/v1/permissions'],
    ['PUT', '/api/v1/permissions'],
    ['GET', '/api/v1/resource-types'],
    ['POST', '/api/v1/resource-types'],
    ['PUT', '/api/v1/resource-types/1'],
    ['DELETE', '/api/v1/resource-types/1'],
  ] as const;

  it.each(endpoints)('%s %s returns 401 when unauthenticated', async (method, url) => {
    const res = await request(app)[method.toLowerCase() as 'get'](url);
    expect(res.status).toBe(401);
  });

  it.each(endpoints)('%s %s returns 403 for the resource role', async (method, url) => {
    const { auth } = await loginAs(app, 'resource');
    const res = await request(app)[method.toLowerCase() as 'get'](url).set(auth).send({});
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('returns 403 on /permissions for project_manager and department_manager', async () => {
    for (const role of ['project_manager', 'department_manager'] as const) {
      const { auth } = await loginAs(app, role);
      expect((await request(app).get('/api/v1/permissions').set(auth)).status).toBe(403);
    }
  });

  it('allows read-only access to resource types for project_manager', async () => {
    const { auth } = await loginAs(app, 'project_manager');
    expect((await request(app).get('/api/v1/resource-types').set(auth)).status).toBe(200);
    expect((await request(app).post('/api/v1/resource-types').set(auth).send({ name: 'X' })).status).toBe(403);
  });
});

describe('resource types', () => {
  it('supports CRUD for the admin', async () => {
    const { auth } = await loginAs(app, 'admin');
    const created = await request(app)
      .post('/api/v1/resource-types')
      .set(auth)
      .send({ name: 'Operatore', color: '#ff0000', description: 'Operatori di linea' });
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({ name: 'Operatore', color: '#ff0000' });
    const id = created.body.data.id as number;
    expect(created.body.data.permission_key).toBe(`resource_type:${id}`);

    const list = await request(app).get('/api/v1/resource-types').set(auth);
    expect(list.body.data).toHaveLength(1);

    const updated = await request(app).put(`/api/v1/resource-types/${id}`).set(auth).send({ name: 'Operatore 2' });
    expect(updated.status).toBe(200);
    expect(updated.body.data.name).toBe('Operatore 2');

    expect((await request(app).get(`/api/v1/resource-types/${id}`).set(auth)).body.data.name).toBe('Operatore 2');
    expect((await request(app).delete(`/api/v1/resource-types/${id}`).set(auth)).status).toBe(200);
    expect((await request(app).get(`/api/v1/resource-types/${id}`).set(auth)).status).toBe(404);
  });

  it('validates input and rejects duplicate names', async () => {
    const { auth } = await loginAs(app, 'admin');
    expect((await request(app).post('/api/v1/resource-types').set(auth).send({ name: '' })).status).toBe(400);
    expect((await request(app).post('/api/v1/resource-types').set(auth).send({ name: 'A', foo: 1 })).status).toBe(400);
    expect((await request(app).post('/api/v1/resource-types').set(auth).send({ name: 'A' })).status).toBe(201);
    expect((await request(app).post('/api/v1/resource-types').set(auth).send({ name: 'A' })).status).toBe(409);
  });

  it('immediately exposes a configurable permission entry for every role', async () => {
    const { auth } = await loginAs(app, 'admin');
    const before = await request(app).get('/api/v1/permissions').set(auth);
    expect(before.body.data.some((row: Row) => row.resource_key.startsWith('resource_type:'))).toBe(false);

    const created = await request(app).post('/api/v1/resource-types').set(auth).send({ name: 'Tecnico' });
    const key = `resource_type:${created.body.data.id}`;

    const after = await request(app).get('/api/v1/permissions').set(auth);
    const rows: Row[] = after.body.data.filter((row: Row) => row.resource_key === key);
    expect(rows.map((row) => row.role).sort()).toEqual([...ROLES].sort());
    for (const row of rows) {
      expect(row).toMatchObject({
        can_read: false,
        can_create: false,
        can_update: false,
        can_delete: false,
        can_approve: false,
        can_export: false,
        data_scope: null,
      });
    }

    // ... ed è subito modificabile
    const put = await request(app)
      .put('/api/v1/permissions')
      .set(auth)
      .send({ permissions: [{ role: 'department_manager', resource_key: key, can_read: true, can_update: true }] });
    expect(put.status).toBe(200);
    const dm = put.body.data.find((row: Row) => row.role === 'department_manager' && row.resource_key === key);
    expect(dm).toMatchObject({ can_read: true, can_update: true, can_create: false });
  });

  it('synthesizes missing permission rows for resource types created without them', async () => {
    const { auth } = await loginAs(app, 'admin');
    const type = await prisma.resourceType.create({ data: { name: 'Legacy' } });
    const res = await request(app).get('/api/v1/permissions').set(auth);
    const rows = res.body.data.filter((row: Row) => row.resource_key === `resource_type:${type.id}`);
    expect(rows).toHaveLength(4);
  });

  it('cleans permission rows on delete and refuses deletion when resources reference the type', async () => {
    const { auth } = await loginAs(app, 'admin');
    const a = await request(app).post('/api/v1/resource-types').set(auth).send({ name: 'Usato' });
    const b = await request(app).post('/api/v1/resource-types').set(auth).send({ name: 'Libero' });
    await prisma.resource.create({ data: { firstName: 'Mario', lastName: 'Rossi', resourceTypeId: a.body.data.id } });

    const blocked = await request(app).delete(`/api/v1/resource-types/${a.body.data.id}`).set(auth);
    expect(blocked.status).toBe(409);
    expect(blocked.body.error.code).toBe('RESOURCE_TYPE_IN_USE');
    expect(await prisma.rolePermission.count({ where: { resourceKey: `resource_type:${a.body.data.id}` } })).toBe(4);

    expect((await request(app).delete(`/api/v1/resource-types/${b.body.data.id}`).set(auth)).status).toBe(200);
    expect(await prisma.rolePermission.count({ where: { resourceKey: `resource_type:${b.body.data.id}` } })).toBe(0);
    const matrix = await request(app).get('/api/v1/permissions').set(auth);
    expect(matrix.body.data.some((row: Row) => row.resource_key === `resource_type:${b.body.data.id}`)).toBe(false);
  });
});

describe('permissions matrix', () => {
  it('returns the full role x section matrix for the admin', async () => {
    const { auth } = await loginAs(app, 'admin');
    const res = await request(app).get('/api/v1/permissions').set(auth);
    expect(res.status).toBe(200);
    const rows: Row[] = res.body.data;
    const keys = new Set(rows.map((row) => row.resource_key));
    for (const key of ['users', 'permissions', 'resource_types', 'resources', 'projects', 'tasks', 'time_logs']) {
      expect(keys).toContain(key);
    }
    expect(rows).toHaveLength(keys.size * ROLES.length);
    expect(rows.find((row) => row.role === 'admin' && row.resource_key === 'users')).toMatchObject({
      can_read: true,
      can_update: true,
    });
  });

  it('applies a permission change on the very next request, without restart or cache', async () => {
    const admin = await loginAs(app, 'admin');
    const pm = await loginAs(app, 'project_manager');
    expect((await request(app).get('/api/v1/users').set(pm.auth)).status).toBe(403);

    const grant = await request(app)
      .put('/api/v1/permissions')
      .set(admin.auth)
      .send({ permissions: [{ role: 'project_manager', resource_key: 'users', can_read: true, data_scope: 'all' }] });
    expect(grant.status).toBe(200);
    expect(
      grant.body.data.find((row: Row) => row.role === 'project_manager' && row.resource_key === 'users'),
    ).toMatchObject({ can_read: true, data_scope: 'all' });
    expect((await request(app).get('/api/v1/users').set(pm.auth)).status).toBe(200);

    await request(app)
      .put('/api/v1/permissions')
      .set(admin.auth)
      .send({ permissions: [{ role: 'project_manager', resource_key: 'users', can_read: false }] });
    expect((await request(app).get('/api/v1/users').set(pm.auth)).status).toBe(403);
  });

  it('validates the payload and rejects unknown resource keys', async () => {
    const { auth } = await loginAs(app, 'admin');
    expect((await request(app).put('/api/v1/permissions').set(auth).send({})).status).toBe(400);
    expect(
      (await request(app).put('/api/v1/permissions').set(auth).send({ permissions: [{ role: 'boss', resource_key: 'users' }] })).status,
    ).toBe(400);
    const unknown = await request(app)
      .put('/api/v1/permissions')
      .set(auth)
      .send({ permissions: [{ role: 'resource', resource_key: 'does_not_exist', can_read: true }] });
    expect(unknown.status).toBe(409);
    expect(unknown.body.error.code).toBe('UNKNOWN_RESOURCE_KEY');
  });

  it('prevents the admin from losing access to the permissions section (atomically)', async () => {
    const { auth } = await loginAs(app, 'admin');
    const res = await request(app)
      .put('/api/v1/permissions')
      .set(auth)
      .send({
        permissions: [
          { role: 'resource', resource_key: 'projects', can_update: true },
          { role: 'admin', resource_key: 'permissions', can_update: false },
        ],
      });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('ADMIN_LOCKOUT_PREVENTED');
    const row = await prisma.rolePermission.findUniqueOrThrow({
      where: { role_resourceKey: { role: 'resource', resourceKey: 'projects' } },
    });
    expect(row.canUpdate).toBe(false);
  });
});
