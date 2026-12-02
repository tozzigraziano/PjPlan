import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import {
  buildApp,
  createResource,
  createResourceType,
  linkUserToResource,
  loginAs,
  prisma,
  resetDb,
} from './helpers';

const app = buildApp();

beforeEach(resetDb);
afterAll(() => prisma.$disconnect());

describe('clients, addresses and plants', () => {
  it('supports CRUD of clients and their addresses', async () => {
    const { auth } = await loginAs(app, 'admin');
    const client = await request(app).post('/api/v1/clients').set(auth).send({ name: 'ACME', contacts: 'Mario 333', notes: 'VIP' });
    expect(client.body.data).toMatchObject({ name: 'ACME', contacts: 'Mario 333' });
    const id = client.body.data.id as number;

    const address = await request(app)
      .post(`/api/v1/clients/${id}/addresses`)
      .set(auth)
      .send({ label: 'Stabilimento', address: 'Via Roma 1', city: 'Torino', postal_code: '10100', lat: 45.07, lng: 7.68 });
    expect(address.status).toBe(201);
    const addressUrl = `/api/v1/clients/${id}/addresses/${address.body.data.id}`;
    expect((await request(app).put(addressUrl).set(auth).send({ city: 'Milano' })).body.data.city).toBe('Milano');
    expect((await request(app).post(`/api/v1/clients/${id}/addresses`).set(auth).send({ address: 'X', lat: 91 })).status).toBe(400);

    const other = await request(app).post('/api/v1/clients').set(auth).send({ name: 'Beta' });
    expect((await request(app).get(`/api/v1/clients/${other.body.data.id}/addresses/${address.body.data.id}`).set(auth)).status).toBe(404);

    expect((await request(app).put(`/api/v1/clients/${id}`).set(auth).send({ contacts: null })).body.data.contacts).toBeNull();
    expect((await request(app).get('/api/v1/clients').query({ q: 'acm' }).set(auth)).body.data).toHaveLength(1);
    expect((await request(app).delete(addressUrl).set(auth)).status).toBe(200);
    expect((await request(app).delete(`/api/v1/clients/${id}`).set(auth)).status).toBe(200);
    expect((await request(app).get(`/api/v1/clients/${id}`).set(auth)).status).toBe(404);
  });

  it('ties client plants to a client and company sites to none', async () => {
    const { auth } = await loginAs(app, 'admin');
    const client = await prisma.client.create({ data: { name: 'ACME' } });
    const missing = await request(app).post('/api/v1/plants').set(auth).send({ type: 'cliente', name: 'Stab. 1' });
    expect(missing.body.error.code).toBe('INVALID_PLANT_CLIENT');
    const ok = await request(app).post('/api/v1/plants').set(auth).send({ type: 'cliente', name: 'Stab. 1', client_id: client.id });
    expect(ok.status).toBe(201);
    const hq = await request(app).post('/api/v1/plants').set(auth).send({ type: 'sede_aziendale', name: 'Sede' });
    expect(hq.status).toBe(201);
    expect((await request(app).get('/api/v1/plants').query({ type: 'cliente' }).set(auth)).body.data).toHaveLength(1);
    expect((await request(app).put(`/api/v1/plants/${hq.body.data.id}`).set(auth).send({ client_id: client.id })).status).toBe(422);
  });
});

describe('resources and availability', () => {
  it('creates resources with defaults, validates working days and requires the resource-type permission', async () => {
    const { auth } = await loginAs(app, 'admin');
    const locked = await prisma.resourceType.create({ data: { name: 'Senza permessi' } });
    const denied = await request(app).post('/api/v1/resources').set(auth).send({ first_name: 'A', last_name: 'B', resource_type_id: locked.id });
    expect(denied.status).toBe(403);

    const type = await createResourceType();
    const body = { first_name: 'Mario', last_name: 'Rossi', resource_type_id: type.id };
    const created = await request(app).post('/api/v1/resources').set(auth).send(body);
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({ hours_per_day: 8, working_days: [1, 2, 3, 4, 5], hidden: false });

    for (const working_days of [[1, 1], [7], [0, 1, 2, 3, 4, 5, 6, 0]]) {
      expect((await request(app).post('/api/v1/resources').set(auth).send({ ...body, working_days })).status).toBe(400);
    }
    expect((await request(app).post('/api/v1/resources').set(auth).send({ ...body, hours_per_day: 0 })).status).toBe(400);
    const id = created.body.data.id as number;
    const updated = await request(app).put(`/api/v1/resources/${id}`).set(auth).send({ working_days: [2, 3, 4, 5, 6], hours_per_day: 6 });
    expect(updated.body.data).toMatchObject({ working_days: [2, 3, 4, 5, 6], hours_per_day: 6 });
    expect((await request(app).put(`/api/v1/resources/${id}/order`).set(auth).send({ sort_order: 3 })).body.data.sort_order).toBe(3);
    expect((await request(app).put(`/api/v1/resources/${id}`).set(auth).send({ resource_type_id: locked.id })).status).toBe(403);
    expect((await request(app).delete(`/api/v1/resources/${id}`).set(auth)).status).toBe(200);
  });

  it("limits the resource role to its own resource (data_scope 'own')", async () => {
    const type = await createResourceType();
    const mine = await createResource(type.id, { firstName: 'Io' });
    const other = await createResource(type.id, { firstName: 'Altro' });
    await linkUserToResource('resource', mine.id);
    const { auth } = await loginAs(app, 'resource');

    const list = await request(app).get('/api/v1/resources').set(auth);
    expect(list.body.data.map((r: { id: number }) => r.id)).toEqual([mine.id]);
    expect((await request(app).get(`/api/v1/resources/${other.id}`).set(auth)).status).toBe(403);
    expect((await request(app).get(`/api/v1/resources/${mine.id}/absences`).set(auth)).status).toBe(200);
    expect((await request(app).get(`/api/v1/resources/${other.id}/permits`).set(auth)).status).toBe(403);
  });

  it('manages absences, permits and travel blocks', async () => {
    const { auth } = await loginAs(app, 'department_manager');
    const resource = await createResource((await createResourceType()).id);
    const base = `/api/v1/resources/${resource.id}`;

    const absence = await request(app).post(`${base}/absences`).set(auth).send({ start_date: '2027-08-09', end_date: '2027-08-13', type: 'ferie' });
    expect(absence.body.data).toMatchObject({ approved: true, type: 'ferie', start_date: '2027-08-09' });
    expect((await request(app).post(`${base}/absences`).set(auth).send({ start_date: '2027-08-13', end_date: '2027-08-09', type: 'ferie' })).status).toBe(422);

    const permit = await request(app).post(`${base}/permits`).set(auth).send({ date: '2027-03-01', start_time: '14:00', end_time: '18:00' });
    expect(permit.body.data).toMatchObject({ date: '2027-03-01', start_time: '14:00', end_time: '18:00' });
    expect((await request(app).post(`${base}/permits`).set(auth).send({ date: '2027-03-01', start_time: '18:00', end_time: '14:00' })).status).toBe(422);

    const block = await request(app).post(`${base}/travel-blocks`).set(auth).send({ start_date: '2027-04-01', end_date: '2027-04-30' });
    expect(block.status).toBe(201);

    const inAugust = await request(app).get(`${base}/absences`).query({ from: '2027-08-01', to: '2027-08-31' }).set(auth);
    expect(inAugust.body.data).toHaveLength(1);
    expect((await request(app).get(`${base}/absences`).query({ from: '2027-09-01' }).set(auth)).body.data).toHaveLength(0);

    expect((await request(app).delete(`${base}/absences/${absence.body.data.id}`).set(auth)).status).toBe(200);
    expect((await request(app).delete(`${base}/permits/${permit.body.data.id}`).set(auth)).status).toBe(200);
    expect((await request(app).delete(`${base}/travel-blocks/${block.body.data.id}`).set(auth)).status).toBe(200);
    expect((await request(app).delete(`${base}/travel-blocks/${block.body.data.id}`).set(auth)).status).toBe(404);
  });
});

describe('holidays', () => {
  it('returns national holidays for the default or requested country', async () => {
    const { auth } = await loginAs(app, 'resource');
    const res = await request(app).get('/api/v1/holidays/national/2026').set(auth);
    expect(res.status).toBe(200);
    expect(res.body.data.country).toBe('IT');
    expect(res.body.data.holidays).toContainEqual({ date: '2026-04-06', name: "Lunedì dell'Angelo" });

    const unsupported = await request(app).get('/api/v1/holidays/national/2026').query({ country: 'FR' }).set(auth);
    expect(unsupported.status).toBe(422);
    expect(unsupported.body.error.code).toBe('UNSUPPORTED_COUNTRY');

    // il setting "default_country" ha la precedenza su DEFAULT_COUNTRY
    await prisma.setting.create({ data: { key: 'default_country', value: 'FR' } });
    expect((await request(app).get('/api/v1/holidays/national/2026').set(auth)).body.error.code).toBe('UNSUPPORTED_COUNTRY');
  });

  it('supports CRUD of local holidays for admins only', async () => {
    const admin = await loginAs(app, 'admin');
    const pm = await loginAs(app, 'project_manager');
    expect((await request(app).post('/api/v1/holidays/local').set(pm.auth).send({ date: '2027-06-24', name: 'San Giovanni' })).status).toBe(403);

    const created = await request(app)
      .post('/api/v1/holidays/local')
      .set(admin.auth)
      .send({ date: '2027-06-24', name: 'San Giovanni', country_code: 'it' });
    expect(created.body.data).toMatchObject({ date: '2027-06-24', country_code: 'IT', plant_id: null });
    const url = `/api/v1/holidays/local/${created.body.data.id}`;
    expect((await request(app).put(url).set(admin.auth).send({ name: 'Patrono' })).body.data.name).toBe('Patrono');
    expect((await request(app).get('/api/v1/holidays/local').query({ year: 2027 }).set(pm.auth)).body.data).toHaveLength(1);
    expect((await request(app).get('/api/v1/holidays/local').query({ year: 2028 }).set(pm.auth)).body.data).toHaveLength(0);
    expect((await request(app).delete(url).set(admin.auth)).status).toBe(200);
  });
});

describe('leave requests workflow', () => {
  async function setup() {
    const type = await createResourceType();
    const resource = await createResource(type.id);
    const other = await createResource(type.id, { firstName: 'Luca' });
    await linkUserToResource('resource', resource.id);
    const employee = await loginAs(app, 'resource');
    const manager = await loginAs(app, 'department_manager');
    return { resource, other, employee, manager };
  }

  it('lets a resource request leave and a manager approve it, creating the absence', async () => {
    const { resource, other, employee, manager } = await setup();
    const created = await request(app)
      .post('/api/v1/leave-requests')
      .set(employee.auth)
      .send({ type: 'ferie', start_date: '2027-08-09', end_date: '2027-08-13', notes: 'Vacanze' });
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({ status: 'pending', resource_id: resource.id });
    const url = `/api/v1/leave-requests/${created.body.data.id}`;

    const foreign = await request(app).post('/api/v1/leave-requests').set(employee.auth).send({ type: 'ferie', start_date: '2027-08-09', resource_id: other.id });
    expect(foreign.status).toBe(403);
    expect((await request(app).put(`${url}/approve`).set(employee.auth).send({})).status).toBe(403);
    expect((await request(app).get('/api/v1/leave-requests').set(employee.auth)).body.data).toHaveLength(1);

    const approved = await request(app).put(`${url}/approve`).set(manager.auth).send({ admin_notes: 'Ok' });
    expect(approved.status).toBe(200);
    expect(approved.body.data.leave_request).toMatchObject({ status: 'approved', admin_notes: 'Ok' });
    expect(approved.body.data.absence).toMatchObject({
      resource_id: resource.id,
      start_date: '2027-08-09',
      end_date: '2027-08-13',
      type: 'ferie',
      approved: true,
    });
    expect(approved.body.data.permit).toBeNull();
    expect(await prisma.absence.count({ where: { resourceId: resource.id } })).toBe(1);

    for (const action of ['approve', 'reject']) {
      const again = await request(app).put(`${url}/${action}`).set(manager.auth).send({});
      expect(again.status).toBe(409);
      expect(again.body.error.code).toBe('LEAVE_REQUEST_ALREADY_DECIDED');
    }
    expect((await request(app).put(url).set(manager.auth).send({ notes: 'x' })).status).toBe(409);
    expect(await prisma.absence.count()).toBe(1);
  });

  it('turns an approved time-range request into a permit and supports rejection', async () => {
    const { resource, employee, manager } = await setup();
    const permit = await request(app)
      .post('/api/v1/leave-requests')
      .set(employee.auth)
      .send({ type: 'permesso', start_date: '2027-03-01', start_time: '09:00', end_time: '11:00' });
    expect(permit.status).toBe(201);
    const approved = await request(app).put(`/api/v1/leave-requests/${permit.body.data.id}/approve`).set(manager.auth).send({});
    expect(approved.body.data.permit).toMatchObject({ resource_id: resource.id, date: '2027-03-01', start_time: '09:00', end_time: '11:00' });
    expect(approved.body.data.absence).toBeNull();

    const multiDay = await request(app)
      .post('/api/v1/leave-requests')
      .set(employee.auth)
      .send({ type: 'permesso', start_date: '2027-03-01', end_date: '2027-03-02', start_time: '09:00', end_time: '11:00' });
    expect(multiDay.body.error.code).toBe('INVALID_LEAVE_RANGE');

    const pending = await request(app).post('/api/v1/leave-requests').set(employee.auth).send({ type: 'altro', start_date: '2027-05-03' });
    const edited = await request(app).put(`/api/v1/leave-requests/${pending.body.data.id}`).set(manager.auth).send({ end_date: '2027-05-04' });
    expect(edited.body.data).toMatchObject({ end_date: '2027-05-04', status: 'pending' });
    const rejected = await request(app).put(`/api/v1/leave-requests/${pending.body.data.id}/reject`).set(manager.auth).send({ admin_notes: 'No' });
    expect(rejected.body.data.leave_request).toMatchObject({ status: 'rejected', admin_notes: 'No' });
    expect(await prisma.absence.count()).toBe(0);

    const admin = await loginAs(app, 'admin');
    expect((await request(app).delete(`/api/v1/leave-requests/${pending.body.data.id}`).set(admin.auth)).status).toBe(200);
    expect((await request(app).delete(`/api/v1/leave-requests/${permit.body.data.id}`).set(admin.auth)).status).toBe(409);
  });
});
