import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { buildApp, loginAs, prisma, resetDb } from './helpers';

const app = buildApp();

beforeEach(resetDb);
afterAll(() => prisma.$disconnect());

describe('authorization on the Phase 3 endpoints', () => {
  const endpoints = [
    ['GET', '/api/v1/clients'],
    ['POST', '/api/v1/clients'],
    ['GET', '/api/v1/plants'],
    ['GET', '/api/v1/resources'],
    ['GET', '/api/v1/leave-requests'],
    ['PUT', '/api/v1/leave-requests/1/approve'],
    ['GET', '/api/v1/holidays/national/2026'],
    ['GET', '/api/v1/holidays/local'],
    ['GET', '/api/v1/templates'],
    ['POST', '/api/v1/templates/1/apply'],
    ['GET', '/api/v1/projects'],
    ['GET', '/api/v1/projects/1/revisions'],
    ['GET', '/api/v1/projects/1/milestones'],
    ['GET', '/api/v1/projects/1/tasks'],
    ['GET', '/api/v1/tasks/1'],
    ['GET', '/api/v1/tasks/1/slots'],
    ['GET', '/api/v1/tasks/1/time-logs'],
    ['POST', '/api/v1/utils/check-conflicts'],
  ] as const;

  it.each(endpoints)('%s %s returns 401 when unauthenticated', async (method, url) => {
    const res = await request(app)[method.toLowerCase() as 'get'](url);
    expect(res.status).toBe(401);
  });

  const forbiddenForResource = [
    ['POST', '/api/v1/clients'],
    ['POST', '/api/v1/plants'],
    ['POST', '/api/v1/resources'],
    ['DELETE', '/api/v1/resources/1'],
    ['POST', '/api/v1/resources/1/absences'],
    ['PUT', '/api/v1/leave-requests/1/approve'],
    ['PUT', '/api/v1/leave-requests/1/reject'],
    ['POST', '/api/v1/holidays/local'],
    ['GET', '/api/v1/templates'],
    ['POST', '/api/v1/templates/1/apply'],
    ['POST', '/api/v1/projects'],
    ['PUT', '/api/v1/projects/1/order'],
    ['POST', '/api/v1/projects/1/revisions'],
    ['POST', '/api/v1/projects/1/tasks'],
    ['PUT', '/api/v1/tasks/1'],
    ['POST', '/api/v1/tasks/1/copy'],
    ['POST', '/api/v1/tasks/1/slots'],
    ['DELETE', '/api/v1/tasks/1/time-logs/1'],
  ] as const;

  it.each(forbiddenForResource)('%s %s returns 403 for the resource role', async (method, url) => {
    const { auth } = await loginAs(app, 'resource');
    const res = await request(app)[method.toLowerCase() as 'get'](url).set(auth).send({});
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('gives the department manager read-only access to projects and tasks', async () => {
    const { auth } = await loginAs(app, 'department_manager');
    expect((await request(app).get('/api/v1/projects').set(auth)).status).toBe(200);
    expect((await request(app).post('/api/v1/projects').set(auth).send({ name: 'X' })).status).toBe(403);
  });
});

describe('project hierarchy Client → Project → Revision → Task', () => {
  it('supports CRUD with computed project hours', async () => {
    const { auth } = await loginAs(app, 'project_manager');
    const client = await request(app).post('/api/v1/clients').set(auth).send({ name: 'ACME', contacts: { email: 'a@b.it' } });
    expect(client.status).toBe(201);

    const project = await request(app)
      .post('/api/v1/projects')
      .set(auth)
      .send({ name: 'Linea 1', client_id: client.body.data.id, code: 'P-01' });
    expect(project.status).toBe(201);
    expect(project.body.data).toMatchObject({ status: 'open', planned_hours: 0, start_date: null, end_date: null });
    const projectUrl = `/api/v1/projects/${project.body.data.id}`;

    const revision = await request(app).post(`${projectUrl}/revisions`).set(auth).send({ code: 'A', title: 'Prima' });
    expect(revision.status).toBe(201);
    const milestone = await request(app).post(`${projectUrl}/milestones`).set(auth).send({ name: 'FAT', date: '2027-02-01' });
    expect(milestone.body.data).toMatchObject({ date: '2027-02-01', completed: false });

    const t1 = await request(app)
      .post(`${projectUrl}/tasks`)
      .set(auth)
      .send({ name: 'Progettazione', planned_hours: 30.5, revision_id: revision.body.data.id, linked_milestone_id: milestone.body.data.id });
    expect(t1.status).toBe(201);
    expect(t1.body.data).toMatchObject({
      planned_hours: 30.5,
      logged_hours: 0,
      remaining_hours: 30.5,
      completion_pct: 0,
      allocated_hours: 0,
      unallocated_hours: 30.5,
      start_date: null,
      due_date: null,
      location_type: 'sede',
      sort_order: 0,
    });
    const t2 = await request(app)
      .post(`${projectUrl}/tasks`)
      .set(auth)
      .send({ name: 'Software', planned_hours: 20, start_date: '2027-01-11', due_date: '2027-01-20', time_slot_start: '08:30', time_slot_end: '12:00' });
    expect(t2.body.data).toMatchObject({ sort_order: 1, time_slot_start: '08:30', time_slot_end: '12:00' });
    await prisma.task.update({ where: { id: t2.body.data.id }, data: { loggedHours: 5, remainingHours: 15 } });

    const fetched = await request(app).get(projectUrl).set(auth);
    expect(fetched.body.data).toMatchObject({
      planned_hours: 50.5,
      logged_hours: 5,
      remaining_hours: 45.5,
      start_date: '2027-01-11',
      end_date: '2027-02-01',
    });
    const list = await request(app).get('/api/v1/projects').query({ client_id: client.body.data.id }).set(auth);
    expect(list.body.data).toEqual([expect.objectContaining({ id: project.body.data.id, planned_hours: 50.5 })]);

    const byRevision = await request(app).get(`${projectUrl}/tasks`).query({ revision_id: revision.body.data.id }).set(auth);
    expect(byRevision.body.data.map((t: { name: string }) => t.name)).toEqual(['Progettazione']);

    const reordered = await request(app).put(`/api/v1/tasks/${t2.body.data.id}/order`).set(auth).send({ sort_order: -1 });
    expect(reordered.body.data.sort_order).toBe(-1);
    const ordered = await request(app).get(`${projectUrl}/tasks`).set(auth);
    expect(ordered.body.data.map((t: { name: string }) => t.name)).toEqual(['Software', 'Progettazione']);
    expect((await request(app).put(`${projectUrl}/order`).set(auth).send({ sort_order: 5 })).body.data.sort_order).toBe(5);

    const renamed = await request(app).put(`${projectUrl}/revisions/${revision.body.data.id}`).set(auth).send({ title: 'Rev A' });
    expect(renamed.body.data.title).toBe('Rev A');
    expect((await request(app).delete(`${projectUrl}/revisions/${revision.body.data.id}`).set(auth)).status).toBe(200);
    expect((await request(app).get(`/api/v1/tasks/${t1.body.data.id}`).set(auth)).body.data.revision_id).toBeNull();

    expect((await request(app).delete(`/api/v1/tasks/${t1.body.data.id}`).set(auth)).status).toBe(200);
    expect((await request(app).get(projectUrl).set(auth)).body.data.planned_hours).toBe(20);
    expect((await request(app).delete(projectUrl).set(auth)).status).toBe(200);
    expect((await request(app).get(projectUrl).set(auth)).status).toBe(404);
    expect(await prisma.task.count()).toBe(0);
  });

  it('validates task dates, time slots and links within the same project', async () => {
    const { auth } = await loginAs(app, 'admin');
    const p1 = await prisma.project.create({ data: { name: 'P1' } });
    const p2 = await prisma.project.create({ data: { name: 'P2' } });
    const foreign = await prisma.task.create({ data: { projectId: p2.id, name: 'Altro' } });
    const url = `/api/v1/projects/${p1.id}/tasks`;
    const post = (body: object) => request(app).post(url).set(auth).send({ name: 'T', ...body });

    expect((await post({ start_date: '2027-02-10', due_date: '2027-02-01' })).body.error.code).toBe('INVALID_DATE_RANGE');
    expect((await post({ time_slot_start: '14:00', time_slot_end: '09:00' })).body.error.code).toBe('INVALID_TIME_RANGE');
    expect((await post({ start_linked_to_ids: [foreign.id] })).body.error.code).toBe('INVALID_TASK_LINK');
    expect((await post({ start_date: '2027-02-30' })).status).toBe(400);
    expect((await post({ logged_hours: 3 })).status).toBe(400);

    const own = await post({});
    const linked = await post({ end_linked_to_ids: [own.body.data.id] });
    expect(linked.status).toBe(201);
    expect(linked.body.data.end_linked_to_ids).toEqual([own.body.data.id]);
    const self = await request(app).put(`/api/v1/tasks/${own.body.data.id}`).set(auth).send({ start_linked_to_ids: [own.body.data.id] });
    expect(self.status).toBe(422);
    expect(self.body.error.code).toBe('INVALID_TASK_LINK');
    expect((await request(app).get('/api/v1/projects/999/tasks').set(auth)).status).toBe(404);
  });

  it("requires client-site addresses to belong to the project's client", async () => {
    const { auth } = await loginAs(app, 'admin');
    const acme = await prisma.client.create({ data: { name: 'ACME' } });
    const other = await prisma.client.create({ data: { name: 'Other' } });
    const acmeAddress = await prisma.clientAddress.create({ data: { clientId: acme.id, address: 'Via Roma 1' } });
    const otherAddress = await prisma.clientAddress.create({ data: { clientId: other.id, address: 'Via Po 2' } });
    const project = await prisma.project.create({ data: { name: 'P', clientId: acme.id } });
    const noClient = await prisma.project.create({ data: { name: 'Interno' } });
    const post = (projectId: number, body: object) =>
      request(app).post(`/api/v1/projects/${projectId}/tasks`).set(auth).send({ name: 'Intervento', ...body });

    const wrong = await post(project.id, { location_type: 'cliente', address_id: otherAddress.id });
    expect(wrong.status).toBe(422);
    expect(wrong.body.error.code).toBe('ADDRESS_NOT_OF_PROJECT_CLIENT');
    expect((await post(noClient.id, { location_type: 'cliente', address_id: acmeAddress.id })).body.error.code).toBe(
      'ADDRESS_NOT_OF_PROJECT_CLIENT',
    );
    expect((await post(project.id, { location_type: 'remoto', address_id: acmeAddress.id })).body.error.code).toBe(
      'INVALID_LOCATION',
    );

    const ok = await post(project.id, { location_type: 'cliente', address_id: acmeAddress.id });
    expect(ok.status).toBe(201);
    expect(ok.body.data).toMatchObject({ location_type: 'cliente', address_id: acmeAddress.id });

    // il cliente del progetto non può cambiare finché i task usano i suoi indirizzi
    const change = await request(app).put(`/api/v1/projects/${project.id}`).set(auth).send({ client_id: other.id });
    expect(change.status).toBe(409);
    expect(change.body.error.code).toBe('PROJECT_CLIENT_IN_USE');
  });

  it('copies a task as an explicit duplicate without slots or logged hours', async () => {
    const { auth } = await loginAs(app, 'admin');
    const project = await prisma.project.create({ data: { name: 'P' } });
    const type = await prisma.resourceType.create({ data: { name: 'T' } });
    const resource = await prisma.resource.create({ data: { firstName: 'A', lastName: 'B', resourceTypeId: type.id } });
    const task = await prisma.task.create({
      data: { projectId: project.id, name: 'Collaudo', plannedHours: 16, loggedHours: 4, remainingHours: 12, completionPct: 25, status: 'in_progress', saturdayWork: true },
    });
    await prisma.allocationSlot.create({
      data: { taskId: task.id, resourceId: resource.id, startDate: new Date('2027-03-01'), endDate: new Date('2027-03-02'), allocatedHours: 16 },
    });

    const copy = await request(app).post(`/api/v1/tasks/${task.id}/copy`).set(auth).send({ name: 'Collaudo 2' });
    expect(copy.status).toBe(201);
    expect(copy.body.data).toMatchObject({
      name: 'Collaudo 2',
      planned_hours: 16,
      logged_hours: 0,
      remaining_hours: 16,
      completion_pct: 0,
      allocated_hours: 0,
      status: 'open',
      saturday_work: true,
      sort_order: 1,
    });
    expect(await prisma.allocationSlot.count()).toBe(1);
  });
});

describe('templates', () => {
  it('creates reusable templates and applies them to new projects', async () => {
    const { auth } = await loginAs(app, 'project_manager');
    const client = await prisma.client.create({ data: { name: 'ACME' } });

    const invalid = await request(app).post('/api/v1/templates').set(auth).send({ name: 'X', tasks: [{ planned_hours: 3 }] });
    expect(invalid.status).toBe(400);

    const template = await request(app)
      .post('/api/v1/templates')
      .set(auth)
      .send({
        name: 'Commessa standard',
        tasks: [
          { name: 'Progettazione', planned_hours: 24 },
          { name: 'Installazione', planned_hours: 16, location_type: 'cliente', saturday_work: true },
        ],
        milestones: [{ name: 'Kick-off' }, { name: 'Consegna', offset_days: 30 }],
      });
    expect(template.status).toBe(201);
    const templateId = template.body.data.id as number;
    expect((await request(app).put(`/api/v1/templates/${templateId}`).set(auth).send({ description: 'Base' })).body.data.description).toBe('Base');

    const applied = await request(app)
      .post(`/api/v1/templates/${templateId}/apply`)
      .set(auth)
      .send({ name: 'Linea ACME', client_id: client.id, base_date: '2027-03-01' });
    expect(applied.status).toBe(201);
    expect(applied.body.data).toMatchObject({ name: 'Linea ACME', client_id: client.id, planned_hours: 40, status: 'open' });

    const projectId = applied.body.data.id as number;
    const tasks = await request(app).get(`/api/v1/projects/${projectId}/tasks`).set(auth);
    expect(tasks.body.data).toEqual([
      expect.objectContaining({ name: 'Progettazione', planned_hours: 24, remaining_hours: 24, unallocated_hours: 24 }),
      expect.objectContaining({ name: 'Installazione', location_type: 'cliente', saturday_work: true }),
    ]);
    const milestones = await request(app).get(`/api/v1/projects/${projectId}/milestones`).set(auth);
    expect(milestones.body.data.map((m: { date: string }) => m.date)).toEqual(['2027-03-01', '2027-03-31']);

    expect((await request(app).post('/api/v1/templates/999/apply').set(auth).send({ name: 'X' })).status).toBe(404);
    expect((await request(app).delete(`/api/v1/templates/${templateId}`).set(auth)).status).toBe(200);
  });
});
