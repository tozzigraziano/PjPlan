import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { buildApp, loginAs, prisma, resetDb } from './helpers';

const app = buildApp({ DEFAULT_COUNTRY: 'IT' });

beforeEach(resetDb);
afterAll(() => prisma.$disconnect());

describe('GET/PUT /settings/:key', () => {
  it('requires authentication', async () => {
    expect((await request(app).get('/api/v1/settings/default_country')).status).toBe(401);
    expect((await request(app).put('/api/v1/settings/default_country').send({ value: 'IT' })).status).toBe(401);
  });

  it('lets every authenticated role read the effective public value, falling back to the environment default', async () => {
    const { auth } = await loginAs(app, 'resource');
    const res = await request(app).get('/api/v1/settings/default_country').set(auth);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ data: { key: 'default_country', value: 'IT', is_default: true, updated_at: null }, error: null });
  });

  it('upserts the value for the admin and returns it to other roles', async () => {
    const admin = (await loginAs(app, 'admin')).auth;
    const first = await request(app).put('/api/v1/settings/default_country').set(admin).send({ value: 'it' });
    expect(first.status).toBe(200);
    expect(first.body.data).toMatchObject({ key: 'default_country', value: 'IT', is_default: false });
    expect(await prisma.setting.findUnique({ where: { key: 'default_country' } })).toMatchObject({ value: 'IT' });

    const second = await request(app).put('/api/v1/settings/default_country').set(admin).send({ value: 'IT' });
    expect(second.status).toBe(200);
    expect(await prisma.setting.count()).toBe(1);

    const pm = (await loginAs(app, 'project_manager')).auth;
    const read = await request(app).get('/api/v1/settings/default_country').set(pm);
    expect(read.body.data.is_default).toBe(false);
  });

  it('forbids writes to roles without the settings update permission', async () => {
    for (const role of ['project_manager', 'department_manager', 'resource'] as const) {
      const { auth } = await loginAs(app, role);
      const res = await request(app).put('/api/v1/settings/default_country').set(auth).send({ value: 'IT' });
      expect(res.status).toBe(403);
    }
    expect(await prisma.setting.count()).toBe(0);
  });

  it('rejects unknown keys, malformed values and unsupported countries', async () => {
    const { auth } = await loginAs(app, 'admin');
    const unknown = await request(app).get('/api/v1/settings/secret_key').set(auth);
    expect(unknown.status).toBe(400);
    expect(unknown.body.error.code).toBe('UNKNOWN_SETTING');
    expect((await request(app).put('/api/v1/settings/secret_key').set(auth).send({ value: 'x' })).status).toBe(400);
    expect((await request(app).put('/api/v1/settings/default_country').set(auth).send({ value: 'ITA' })).status).toBe(400);
    expect((await request(app).put('/api/v1/settings/default_country').set(auth).send({ value: 5 })).status).toBe(400);
    const unsupported = await request(app).put('/api/v1/settings/default_country').set(auth).send({ value: 'FR' });
    expect(unsupported.status).toBe(422);
    expect(unsupported.body.error.code).toBe('UNSUPPORTED_COUNTRY');
    expect(await prisma.setting.count()).toBe(0);
  });
});
