import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { buildApp, createResource, createResourceType, linkUserToResource, loginAs, prisma, resetDb, USERS } from './helpers';

const app = buildApp();

beforeEach(resetDb);
afterAll(() => prisma.$disconnect());

async function setup() {
  const { auth } = await loginAs(app, 'admin');
  const project = await prisma.project.create({ data: { name: 'Impianto' } });
  const task = await prisma.task.create({
    data: { projectId: project.id, name: 'Montaggio', plannedHours: 10, remainingHours: 10 },
  });
  const admin = await prisma.user.findUniqueOrThrow({ where: { email: USERS.admin } });
  return { auth, project, task, admin, base: `/api/v1/projects/${project.id}` };
}

async function setupResource() {
  const type = await createResourceType();
  return createResource(type.id);
}

describe('authorization on the project sub-modules', () => {
  const urls = [
    '/api/v1/projects/1/interventions',
    '/api/v1/projects/1/issues',
    '/api/v1/projects/1/attachments',
    '/api/v1/projects/1/updates',
    '/api/v1/projects/1/offers',
    '/api/v1/meetings',
    '/api/v1/offers/1/lines',
    '/api/v1/tasks/1/comments',
    '/api/v1/notifications',
  ];
  it.each(urls)('GET %s returns 401 when unauthenticated', async (url) => {
    expect((await request(app).get(url)).status).toBe(401);
  });

  it.each([
    '/api/v1/projects/1/interventions',
    '/api/v1/projects/1/issues',
    '/api/v1/projects/1/attachments',
    '/api/v1/projects/1/offers',
  ])('POST %s returns 403 for the resource role (no permission on the section)', async (url) => {
    const { auth } = await loginAs(app, 'resource');
    const res = await request(app).post(url).set(auth).send({});
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('gives the department manager read-only access to issues', async () => {
    const { project } = await setup();
    const { auth } = await loginAs(app, 'department_manager');
    expect((await request(app).get(`/api/v1/projects/${project.id}/issues`).set(auth)).status).toBe(200);
    const res = await request(app).post(`/api/v1/projects/${project.id}/issues`).set(auth).send({ title: 'X' });
    expect(res.status).toBe(403);
  });
});

describe('interventions', () => {
  it('supports CRUD, filters and validates the resource', async () => {
    const { auth, base } = await setup();
    const resource = await setupResource();

    const created = await request(app)
      .post(`${base}/interventions`)
      .set(auth)
      .send({ date: '2027-03-01', description: 'Sopralluogo', hours: 2.5, resource_id: resource.id });
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({ date: '2027-03-01', hours: 2.5, resource_id: resource.id });
    await request(app).post(`${base}/interventions`).set(auth).send({ date: '2027-04-01', description: 'Collaudo' });

    const bad = await request(app).post(`${base}/interventions`).set(auth).send({ date: '2027-04-01', description: 'X', resource_id: 999 });
    expect(bad.status).toBe(422);
    expect(bad.body.error.code).toBe('INVALID_RESOURCE');

    const filtered = await request(app).get(`${base}/interventions?from=2027-03-15`).set(auth);
    expect(filtered.body.data.map((i: { description: string }) => i.description)).toEqual(['Collaudo']);

    const id = created.body.data.id as number;
    const updated = await request(app).put(`${base}/interventions/${id}`).set(auth).send({ hours: null, notes: 'ok' });
    expect(updated.body.data).toMatchObject({ hours: null, notes: 'ok', description: 'Sopralluogo' });
    expect((await request(app).delete(`${base}/interventions/${id}`).set(auth)).status).toBe(200);
    expect((await request(app).get(`${base}/interventions/${id}`).set(auth)).status).toBe(404);
  });
});

describe('client issues', () => {
  it('maps the in-corso status, filters and notifies the assigned user', async () => {
    const { auth, base } = await setup();
    const pm = await prisma.user.findUniqueOrThrow({ where: { email: USERS.project_manager } });

    const created = await request(app)
      .post(`${base}/issues`)
      .set(auth)
      .send({ title: 'Perdita olio', severity: 'alta', status: 'in-corso', assigned_to_user_id: pm.id, due_date: '2027-05-01' });
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({ status: 'in-corso', severity: 'alta', source: 'client', assigned_to_user_id: pm.id });
    await request(app).post(`${base}/issues`).set(auth).send({ title: 'Altro', source: 'internal' });

    const list = await request(app).get(`${base}/issues?status=in-corso`).set(auth);
    expect(list.body.data).toHaveLength(1);
    const unknownUser = await request(app).post(`${base}/issues`).set(auth).send({ title: 'X', assigned_to_user_id: 9999 });
    expect(unknownUser.body.error.code).toBe('INVALID_USER');

    const notifications = await prisma.notification.findMany({ where: { userId: pm.id } });
    expect(notifications).toEqual([expect.objectContaining({ type: 'issue_assigned', link: `/projects/${created.body.data.project_id}/issues` })]);

    // la riassegnazione a un altro utente notifica il nuovo assegnatario, non chi è già assegnato
    const dm = await prisma.user.findUniqueOrThrow({ where: { email: USERS.department_manager } });
    await request(app).put(`${base}/issues/${created.body.data.id}`).set(auth).send({ assigned_to_user_id: pm.id });
    await request(app).put(`${base}/issues/${created.body.data.id}`).set(auth).send({ assigned_to_user_id: dm.id });
    expect(await prisma.notification.count({ where: { userId: pm.id } })).toBe(1);
    expect(await prisma.notification.count({ where: { userId: dm.id } })).toBe(1);
  });

  it('creates a task from an issue and links it, then refuses a second creation', async () => {
    const { auth, base, project } = await setup();
    const pm = await prisma.user.findUniqueOrThrow({ where: { email: USERS.project_manager } });
    const issue = await request(app)
      .post(`${base}/issues`)
      .set(auth)
      .send({ title: 'Sostituire guarnizione', description: 'Dettagli', due_date: '2027-06-10', assigned_to_user_id: pm.id });

    const res = await request(app).post(`/api/v1/issues/${issue.body.data.id}/create-task`).set(auth).send({ planned_hours: 6 });
    expect(res.status).toBe(201);
    expect(res.body.data.task).toMatchObject({
      project_id: project.id,
      name: 'Sostituire guarnizione',
      description: 'Dettagli',
      due_date: '2027-06-10',
      planned_hours: 6,
      task_owner_id: pm.id,
      status: 'open',
    });
    expect(res.body.data.issue.linked_task_id).toBe(res.body.data.task.id);

    const again = await request(app).post(`/api/v1/issues/${issue.body.data.id}/create-task`).set(auth).send({});
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('ISSUE_ALREADY_LINKED');
    expect(await prisma.task.count({ where: { projectId: project.id } })).toBe(2);
  });

  it('links an existing task only if it belongs to the same project', async () => {
    const { auth, base, task } = await setup();
    const other = await prisma.project.create({ data: { name: 'Altro' } });
    const foreignTask = await prisma.task.create({ data: { projectId: other.id, name: 'Estraneo' } });
    const issue = await request(app).post(`${base}/issues`).set(auth).send({ title: 'Segnalazione' });
    const url = `/api/v1/issues/${issue.body.data.id}/link-task`;

    const wrong = await request(app).put(url).set(auth).send({ task_id: foreignTask.id });
    expect(wrong.status).toBe(422);
    expect(wrong.body.error.code).toBe('INVALID_TASK');
    expect((await request(app).put(url).set(auth).send({ task_id: 9999 })).status).toBe(422);

    const ok = await request(app).put(url).set(auth).send({ task_id: task.id });
    expect(ok.body.data.linked_task_id).toBe(task.id);
    expect((await request(app).put(url).set(auth).send({ task_id: null })).body.data.linked_task_id).toBeNull();
  });
});

describe('attachments (metadata only)', () => {
  it('stores project and task attachments with the current user as uploader', async () => {
    const { auth, base, task, admin } = await setup();
    const other = await prisma.project.create({ data: { name: 'Altro' } });
    const foreignTask = await prisma.task.create({ data: { projectId: other.id, name: 'Estraneo' } });

    const projectDoc = await request(app)
      .post(`${base}/attachments`)
      .set(auth)
      .send({ title: 'Capitolato', file_name: 'capitolato.pdf', file_url: 'https://example.com/capitolato.pdf' });
    expect(projectDoc.status).toBe(201);
    expect(projectDoc.body.data).toMatchObject({ uploaded_by: admin.id, task_id: null, file_name: 'capitolato.pdf' });
    const taskDoc = await request(app)
      .post(`${base}/attachments`)
      .set(auth)
      .send({ title: 'Schema', file_url: 'C:\\docs\\schema.dwg', task_id: task.id });
    expect(taskDoc.body.data).toMatchObject({ task_id: task.id, file_url: 'C:\\docs\\schema.dwg' });

    expect((await request(app).get(`${base}/attachments?task_id=${task.id}`).set(auth)).body.data).toHaveLength(1);
    expect((await request(app).get(`${base}/attachments`).set(auth)).body.data).toHaveLength(2);

    const script = await request(app).post(`${base}/attachments`).set(auth).send({ title: 'X', file_url: 'javascript:alert(1)' });
    expect(script.status).toBe(400);
    const foreign = await request(app).post(`${base}/attachments`).set(auth).send({ title: 'X', task_id: foreignTask.id });
    expect(foreign.body.error.code).toBe('INVALID_TASK');

    const updated = await request(app).put(`${base}/attachments/${projectDoc.body.data.id}`).set(auth).send({ notes: 'rev. B' });
    expect(updated.body.data).toMatchObject({ notes: 'rev. B', uploaded_by: admin.id });
    expect((await request(app).delete(`${base}/attachments/${projectDoc.body.data.id}`).set(auth)).status).toBe(200);
  });
});

describe('project updates', () => {
  it('records the author and supports edit/delete', async () => {
    const { auth, base, admin } = await setup();
    const created = await request(app).post(`${base}/updates`).set(auth).send({ title: 'Avanzamento', content: '## Fatto\n- punto' });
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({ author_id: admin.id, title: 'Avanzamento' });
    const id = created.body.data.id as number;
    const updated = await request(app).put(`${base}/updates/${id}`).set(auth).send({ title: 'Avanzamento 2' });
    expect(updated.body.data).toMatchObject({ title: 'Avanzamento 2', content: '## Fatto\n- punto' });
    expect((await request(app).get(`${base}/updates`).set(auth)).body.data).toHaveLength(1);
    expect((await request(app).delete(`${base}/updates/${id}`).set(auth)).status).toBe(200);
  });
});

describe('offers', () => {
  it('manages lines with totals and copies an offer with all its lines', async () => {
    const { auth, base } = await setup();
    const offer = await request(app).post(`${base}/offers`).set(auth).send({ title: 'Offerta A' });
    expect(offer.status).toBe(201);
    const id = offer.body.data.id as number;

    const first = await request(app).post(`/api/v1/offers/${id}/lines`).set(auth).send({ phase: 'Progettazione', estimated_hours: 10, unit_cost: 50 });
    expect(first.status).toBe(201);
    expect(first.body.data).toMatchObject({ unit_cost: 50, sort_order: 0 });
    await request(app).post(`/api/v1/offers/${id}/lines`).set(auth).send({ phase: 'Montaggio', estimated_hours: 20, unit_cost: 40.5 });

    const detail = await request(app).get(`/api/v1/offers/${id}`).set(auth);
    expect(detail.body.data).toMatchObject({ total_hours: 30, total_cost: 1310 });
    expect(detail.body.data.lines.map((l: { phase: string }) => l.phase)).toEqual(['Progettazione', 'Montaggio']);

    const lineUrl = `/api/v1/offers/${id}/lines/${first.body.data.id}`;
    const edited = await request(app).put(lineUrl).set(auth).send({ estimated_hours: 12 });
    expect(edited.body.data).toMatchObject({ estimated_hours: 12, phase: 'Progettazione' });

    const copy = await request(app).post(`/api/v1/offers/${id}/copy`).set(auth).send({});
    expect(copy.status).toBe(201);
    expect(copy.body.data).toMatchObject({ title: 'Offerta A (copy)', total_hours: 32 });
    expect(copy.body.data.id).not.toBe(id);
    expect(copy.body.data.lines.map((l: { id: number }) => l.id)).not.toContain(first.body.data.id);
    expect(await prisma.offerLine.count()).toBe(4);

    expect((await request(app).delete(lineUrl).set(auth)).status).toBe(200);
    const list = await request(app).get(`${base}/offers`).set(auth);
    expect(list.body.data.map((o: { total_hours: number }) => o.total_hours)).toEqual([20, 32]);
    await request(app).delete(`${base}/offers/${id}`).set(auth);
    expect(await prisma.offerLine.count()).toBe(2);
  });

  it('stores code, status, execution period and markdown notes, rejecting an inverted period', async () => {
    const { auth, base } = await setup();
    const notes = '## Condizioni\n\n| Voce | Ore |\n| --- | --- |\n| Montaggio | 8 |';
    const created = await request(app)
      .post(`${base}/offers`)
      .set(auth)
      .send({ title: 'Offerta B', code: 'OFF-2026-01', status: 'inviata', execution_start: '2026-05-04', execution_end: '2026-05-15', notes });
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({ code: 'OFF-2026-01', status: 'inviata', execution_start: '2026-05-04', execution_end: '2026-05-15', notes });
    const id = created.body.data.id as number;

    const defaults = await request(app).post(`${base}/offers`).set(auth).send({ title: 'Senza dati' });
    expect(defaults.body.data).toMatchObject({ code: null, status: 'in-corso', execution_start: null, execution_end: null });

    const accepted = await request(app).put(`${base}/offers/${id}`).set(auth).send({ status: 'in-corso', code: '' });
    expect(accepted.body.data).toMatchObject({ status: 'in-corso', code: null, execution_start: '2026-05-04' });

    const badPeriod = await request(app).put(`${base}/offers/${id}`).set(auth).send({ execution_end: '2026-05-01' });
    expect(badPeriod.status).toBe(422);
    expect(badPeriod.body.error.code).toBe('INVALID_DATE_RANGE');
    expect((await request(app).post(`${base}/offers`).set(auth).send({ title: 'X', execution_start: '2026-06-02', execution_end: '2026-06-01' })).status).toBe(422);
    expect((await request(app).post(`${base}/offers`).set(auth).send({ title: 'X', status: 'boh' })).status).toBe(400);
    expect((await request(app).put(`${base}/offers/${id}`).set(auth).send({ execution_start: null, execution_end: null })).body.data).toMatchObject({
      execution_start: null,
      execution_end: null,
    });
  });

  it('attaches and links documents to an offer like project attachments', async () => {
    const { auth, base, task } = await setup();
    const other = await prisma.project.create({ data: { name: 'Altro' } });
    const foreignOffer = await prisma.offer.create({ data: { projectId: other.id, title: 'Estranea' } });
    const offer = (await request(app).post(`${base}/offers`).set(auth).send({ title: 'Offerta C' })).body.data;

    const link = await request(app)
      .post(`${base}/attachments`)
      .set(auth)
      .send({ title: 'Preventivo firmato', file_url: 'https://example.com/offerta.pdf', offer_id: offer.id });
    expect(link.status).toBe(201);
    expect(link.body.data).toMatchObject({ offer_id: offer.id, task_id: null, file_url: 'https://example.com/offerta.pdf' });

    expect((await request(app).get(`${base}/attachments?offer_id=${offer.id}`).set(auth)).body.data).toHaveLength(1);
    await request(app).post(`${base}/attachments`).set(auth).send({ title: 'Di progetto' });
    expect((await request(app).get(`${base}/attachments`).set(auth)).body.data).toHaveLength(2);

    const foreign = await request(app).post(`${base}/attachments`).set(auth).send({ title: 'X', offer_id: foreignOffer.id });
    expect(foreign.body.error.code).toBe('INVALID_OFFER');
    const both = await request(app).post(`${base}/attachments`).set(auth).send({ title: 'X', offer_id: offer.id, task_id: task.id });
    expect(both.status).toBe(400);

    // Spostare l'allegato su un task lo toglie dall'offerta
    const moved = await request(app).put(`${base}/attachments/${link.body.data.id}`).set(auth).send({ task_id: task.id });
    expect(moved.body.data).toMatchObject({ task_id: task.id, offer_id: null });
  });
});

describe('meetings', () => {
  it('saves long minutes pasted from an email: non-Windows-1252 characters and bodies above 100 KB', async () => {
    const { auth, project } = await setup();
    const email = '**Sintesi**\n\n- Interventi software → da remoto (≈ 1–1,5 h/giorno)\n- 🙂 pausa mensa\n';
    const created = await request(app).post('/api/v1/meetings').set(auth).send({ project_id: project.id, title: 'Sync CTF', date: '2026-12-09', minutes: email });
    expect(created.status).toBe(201);
    expect(created.body.data.minutes).toBe(email);

    const longMinutes = '→'.repeat(100_000);
    const long = await request(app).post('/api/v1/meetings').set(auth).send({ project_id: project.id, title: 'Lunga', date: '2026-12-09', minutes: longMinutes });
    expect(long.status).toBe(201);
    expect(long.body.data.minutes).toHaveLength(100_000);
  });

  it('stores participants, validates them and filters by project and resource', async () => {
    const { auth, project } = await setup();
    const type = await createResourceType('Tecnico2');
    const r1 = await createResource(type.id, { firstName: 'Anna' });
    const r2 = await createResource(type.id, { firstName: 'Luca' });

    const created = await request(app)
      .post('/api/v1/meetings')
      .set(auth)
      .send({
        project_id: project.id,
        title: 'Kick-off',
        date: '2027-03-01',
        start_time: '09:00',
        end_time: '10:30',
        minutes: '## Decisioni\n- ok',
        resource_ids: [r1.id, r2.id, r1.id],
      });
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({ project_id: project.id, start_time: '09:00', resource_ids: [r1.id, r2.id] });
    await request(app).post('/api/v1/meetings').set(auth).send({ title: 'Generale', date: '2027-03-02', resource_ids: [r2.id] });

    expect((await request(app).get(`/api/v1/meetings?project_id=${project.id}`).set(auth)).body.data).toHaveLength(1);
    expect((await request(app).get(`/api/v1/meetings?resource_id=${r1.id}`).set(auth)).body.data).toHaveLength(1);
    expect((await request(app).get(`/api/v1/meetings?resource_id=${r2.id}`).set(auth)).body.data).toHaveLength(2);

    const bad = await request(app).post('/api/v1/meetings').set(auth).send({ title: 'X', date: '2027-03-02', resource_ids: [9999] });
    expect(bad.body.error.code).toBe('INVALID_RESOURCE');
    const times = await request(app).post('/api/v1/meetings').set(auth).send({ title: 'X', date: '2027-03-02', start_time: '11:00', end_time: '10:00' });
    expect(times.body.error.code).toBe('INVALID_TIME_RANGE');
    const recurrence = await request(app).post('/api/v1/meetings').set(auth).send({ title: 'X', date: '2027-03-02', day_of_week: 2 });
    expect(recurrence.body.error.code).toBe('INVALID_RECURRENCE');

    const id = created.body.data.id as number;
    const updated = await request(app).put(`/api/v1/meetings/${id}`).set(auth).send({ resource_ids: [r2.id], recurrent: true, day_of_week: 1 });
    expect(updated.body.data).toMatchObject({ resource_ids: [r2.id], recurrent: true, day_of_week: 1 });
    expect((await request(app).delete(`/api/v1/meetings/${id}`).set(auth)).status).toBe(200);
    expect(await prisma.meetingResource.count()).toBe(1);
  });

  it("limits the resource role (data_scope 'own') to meetings it takes part in", async () => {
    const { auth } = await setup();
    const type = await createResourceType('Tecnico3');
    const mine = await createResource(type.id, { firstName: 'Mia' });
    const other = await createResource(type.id, { firstName: 'Altro' });
    await linkUserToResource('resource', mine.id);
    const own = await request(app).post('/api/v1/meetings').set(auth).send({ title: 'Mia', date: '2027-03-01', resource_ids: [mine.id] });
    const foreign = await request(app).post('/api/v1/meetings').set(auth).send({ title: 'Altrui', date: '2027-03-01', resource_ids: [other.id] });

    const { auth: resourceAuth } = await loginAs(app, 'resource');
    const list = await request(app).get('/api/v1/meetings').set(resourceAuth);
    expect(list.body.data.map((m: { title: string }) => m.title)).toEqual(['Mia']);
    expect((await request(app).get(`/api/v1/meetings/${own.body.data.id}`).set(resourceAuth)).status).toBe(200);
    const denied = await request(app).get(`/api/v1/meetings/${foreign.body.data.id}`).set(resourceAuth);
    expect(denied.status).toBe(403);
    expect(denied.body.error.code).toBe('OUT_OF_SCOPE');
  });
});

describe('closed projects block writes on every sub-module', () => {
  it('returns 409 PROJECT_CLOSED for create/update/delete and for task creation from an issue', async () => {
    const { auth, base, project } = await setup();
    const resource = await setupResource();
    const issue = await prisma.clientIssue.create({ data: { projectId: project.id, title: 'S' } });
    const offer = await prisma.offer.create({ data: { projectId: project.id, title: 'O' } });
    const meeting = await prisma.meeting.create({ data: { projectId: project.id, title: 'M', date: new Date('2027-03-01') } });
    const intervention = await prisma.projectIntervention.create({
      data: { projectId: project.id, date: new Date('2027-03-01'), description: 'D' },
    });
    await prisma.project.update({ where: { id: project.id }, data: { status: 'closed' } });

    const calls: [string, string, object][] = [
      ['post', `${base}/interventions`, { date: '2027-03-01', description: 'X' }],
      ['put', `${base}/interventions/${intervention.id}`, { notes: 'x' }],
      ['delete', `${base}/interventions/${intervention.id}`, {}],
      ['post', `${base}/issues`, { title: 'X' }],
      ['put', `${base}/issues/${issue.id}`, { title: 'Y' }],
      ['post', `/api/v1/issues/${issue.id}/create-task`, {}],
      ['put', `/api/v1/issues/${issue.id}/link-task`, { task_id: null }],
      ['post', `${base}/attachments`, { title: 'X' }],
      ['post', `${base}/updates`, { title: 'X' }],
      ['post', `${base}/offers`, { title: 'X' }],
      ['post', `/api/v1/offers/${offer.id}/lines`, { phase: 'X' }],
      ['post', `/api/v1/offers/${offer.id}/copy`, {}],
      ['post', '/api/v1/meetings', { title: 'X', date: '2027-03-01', project_id: project.id, resource_ids: [resource.id] }],
      ['put', `/api/v1/meetings/${meeting.id}`, { title: 'Y' }],
      ['delete', `/api/v1/meetings/${meeting.id}`, {}],
    ];
    for (const [method, url, body] of calls) {
      const res = await request(app)[method as 'post'](url).set(auth).send(body);
      expect([method, url, res.status, res.body.error?.code]).toEqual([method, url, 409, 'PROJECT_CLOSED']);
    }
    // la lettura resta possibile
    expect((await request(app).get(`${base}/issues`).set(auth)).status).toBe(200);
  });
});
