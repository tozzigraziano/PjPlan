import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { buildApp, createResource, createResourceType, linkUserToResource, loginAs, prisma, resetDb, USERS } from './helpers';

const app = buildApp();

beforeEach(resetDb);
afterAll(() => prisma.$disconnect());

const user = (email: string) => prisma.user.findUniqueOrThrow({ where: { email } });

const createProject = (auth: { Authorization: string }, body: Record<string, unknown>) =>
  request(app).post('/api/v1/projects').set(auth).send({ name: 'P', ...body });

describe('client addresses: province', () => {
  it('stores, updates and returns the province together with lat/lng', async () => {
    const { auth } = await loginAs(app, 'project_manager');
    const client = await prisma.client.create({ data: { name: 'ACME' } });
    const created = await request(app)
      .post(`/api/v1/clients/${client.id}/addresses`)
      .set(auth)
      .send({ address: 'Via Roma 1', city: 'Milano', province: 'MI', lat: 45.46, lng: 9.19 });
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({ province: 'MI', lat: 45.46, lng: 9.19 });
    const updated = await request(app)
      .put(`/api/v1/clients/${client.id}/addresses/${created.body.data.id}`)
      .set(auth)
      .send({ province: 'TO' });
    expect(updated.body.data).toMatchObject({ province: 'TO', city: 'Milano' });
    const list = await request(app).get(`/api/v1/clients/${client.id}/addresses`).set(auth);
    expect(list.body.data[0].province).toBe('TO');
    expect(
      (await request(app).post(`/api/v1/clients/${client.id}/addresses`).set(auth).send({ address: 'X', lat: 91 })).status,
    ).toBe(400);
  });
});

describe('resources: email', () => {
  it('validates, normalizes and returns the optional email', async () => {
    const { auth } = await loginAs(app, 'admin');
    const type = await createResourceType();
    const base = { first_name: 'Anna', last_name: 'Bianchi', resource_type_id: type.id };
    const created = await request(app).post('/api/v1/resources').set(auth).send({ ...base, email: ' Anna.Bianchi@Example.com ' });
    expect(created.status).toBe(201);
    expect(created.body.data.email).toBe('anna.bianchi@example.com');
    expect((await request(app).post('/api/v1/resources').set(auth).send({ ...base, email: 'non-una-email' })).status).toBe(400);
    const cleared = await request(app).put(`/api/v1/resources/${created.body.data.id}`).set(auth).send({ email: '' });
    expect(cleared.status).toBe(200);
    expect(cleared.body.data.email).toBeNull();
    const none = await request(app).post('/api/v1/resources').set(auth).send(base);
    expect(none.body.data.email).toBeNull();
  });

  it('uses the resource email and the linked users as email recipients (deduplicated)', async () => {
    const { auth } = await loginAs(app, 'admin');
    const type = await createResourceType();
    const mario = await createResource(type.id, { firstName: 'Mario' });
    const anna = await createResource(type.id, { firstName: 'Anna' });
    const luca = await createResource(type.id, { firstName: 'Luca' });
    await linkUserToResource('resource', mario.id);
    await prisma.resource.update({ where: { id: mario.id }, data: { email: 'RESOURCE@test.local' } });
    await prisma.resource.update({ where: { id: anna.id }, data: { email: 'anna@example.com' } });
    const recipients = async (id: number) =>
      (await request(app).get(`/api/v1/resources/${id}/export/email`).set(auth)).body.data.recipients;
    expect(await recipients(mario.id)).toEqual(['resource@test.local']);
    expect(await recipients(anna.id)).toEqual(['anna@example.com']);
    expect(await recipients(luca.id)).toEqual([]);

    await prisma.resource.update({ where: { id: mario.id }, data: { email: 'mario@example.com' } });
    expect(await recipients(mario.id)).toEqual(['mario@example.com', 'resource@test.local']);
  });

  it('adds the email of resources with slots to the project recipients', async () => {
    const { auth } = await loginAs(app, 'admin');
    const type = await createResourceType();
    const anna = await createResource(type.id, { firstName: 'Anna' });
    await prisma.resource.update({ where: { id: anna.id }, data: { email: 'anna@example.com' } });
    const project = await prisma.project.create({ data: { name: 'P' } });
    const task = await prisma.task.create({ data: { projectId: project.id, name: 'T' } });
    await prisma.allocationSlot.create({
      data: { taskId: task.id, resourceId: anna.id, startDate: new Date('2027-03-01'), endDate: new Date('2027-03-02'), allocatedHours: 8 },
    });
    const mail = await request(app).get(`/api/v1/projects/${project.id}/export/email`).set(auth);
    expect(mail.body.data.recipients).toEqual(['anna@example.com']);
  });
});

describe('projects: client_code and computed dates', () => {
  it('stores the client code, searches it and prints it in reports', async () => {
    const { auth } = await loginAs(app, 'project_manager');
    const created = await createProject(auth, { name: 'Linea', code: 'P-1', client_code: ' CL-77 ' });
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({ code: 'P-1', client_code: 'CL-77' });
    await createProject(auth, { name: 'Altro', code: 'P-2' });
    const found = await request(app).get('/api/v1/projects').query({ q: 'cl-77' }).set(auth);
    expect(found.body.data.map((p: { name: string }) => p.name)).toEqual(['Linea']);
    const updated = await request(app).put(`/api/v1/projects/${created.body.data.id}`).set(auth).send({ client_code: '' });
    expect(updated.body.data.client_code).toBeNull();
    await request(app).put(`/api/v1/projects/${created.body.data.id}`).set(auth).send({ client_code: 'Z-9' });
    const md = await request(app).get(`/api/v1/projects/${created.body.data.id}/export/markdown?lang=it`).set(auth);
    expect(md.text).toContain('Codice cliente:** Z-9');
  });

  it('rejects start_date/end_date as input and computes them from tasks and milestones', async () => {
    const { auth } = await loginAs(app, 'project_manager');
    expect((await createProject(auth, { start_date: '2027-01-01' })).status).toBe(400);
    const project = (await createProject(auth, { name: 'Date' })).body.data;
    const url = `/api/v1/projects/${project.id}`;
    expect(project).toMatchObject({ start_date: null, end_date: null });

    // solo milestone
    await request(app).post(`${url}/milestones`).set(auth).send({ name: 'M1', date: '2027-05-10' });
    expect((await request(app).get(url).set(auth)).body.data).toMatchObject({ start_date: '2027-05-10', end_date: '2027-05-10' });

    // task: la prima data di inizio e l'ultima scadenza (i null sono ignorati), milestone incluse
    await request(app).post(`${url}/tasks`).set(auth).send({ name: 'A', start_date: '2027-06-01', due_date: '2027-06-20' });
    await request(app).post(`${url}/tasks`).set(auth).send({ name: 'B' });
    await request(app).post(`${url}/tasks`).set(auth).send({ name: 'C', start_date: '2027-05-20' });
    const fetched = (await request(app).get(url).set(auth)).body.data;
    expect(fetched).toMatchObject({ start_date: '2027-05-10', end_date: '2027-06-20' });
    const list = (await request(app).get('/api/v1/projects').set(auth)).body.data;
    expect(list[0]).toMatchObject({ start_date: '2027-05-10', end_date: '2027-06-20' });
  });

  it('ignores the legacy start/end columns', async () => {
    const { auth } = await loginAs(app, 'project_manager');
    const legacy = await prisma.project.create({ data: { name: 'Vecchio', startDate: new Date('2020-01-01'), endDate: new Date('2020-12-31') } });
    const res = await request(app).get(`/api/v1/projects/${legacy.id}`).set(auth);
    expect(res.body.data).toMatchObject({ start_date: null, end_date: null });
  });
});

describe('projects: unique code', () => {
  it('rejects a duplicate code (case-insensitive, trimmed) on create and update', async () => {
    const { auth } = await loginAs(app, 'project_manager');
    const first = await createProject(auth, { code: ' ABC-1 ' });
    expect(first.body.data.code).toBe('ABC-1');
    const dup = await createProject(auth, { code: 'abc-1' });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('PROJECT_CODE_EXISTS');
    expect((await createProject(auth, { code: '  ABC-1  ' })).status).toBe(409);

    const other = (await createProject(auth, { code: 'ABC-2' })).body.data;
    const clash = await request(app).put(`/api/v1/projects/${other.id}`).set(auth).send({ code: 'Abc-1' });
    expect(clash.status).toBe(409);
    expect(clash.body.error.code).toBe('PROJECT_CODE_EXISTS');
    expect((await request(app).put(`/api/v1/projects/${other.id}`).set(auth).send({ code: 'ABC-3' })).body.data.code).toBe('ABC-3');
    // lo stesso progetto può mantenere (o riscrivere in altra forma) il proprio codice
    expect((await request(app).put(`/api/v1/projects/${other.id}`).set(auth).send({ code: 'abc-3' })).status).toBe(200);
    // il codice cliente non è soggetto al vincolo
    expect((await createProject(auth, { code: 'X-1', client_code: 'CL' })).status).toBe(201);
    expect((await createProject(auth, { code: 'X-2', client_code: 'CL' })).status).toBe(201);
  });

  it('allows several projects without code (empty or blank)', async () => {
    const { auth } = await loginAs(app, 'project_manager');
    for (const code of [undefined, null, '', '   ']) {
      const res = await createProject(auth, code === undefined ? {} : { code });
      expect(res.status).toBe(201);
      expect(res.body.data.code).toBeNull();
    }
  });

  it('keeps projects with pre-existing duplicates editable unless the code is changed to a used one', async () => {
    const { auth } = await loginAs(app, 'project_manager');
    const a = await prisma.project.create({ data: { name: 'A', code: 'DUP' } });
    await prisma.project.create({ data: { name: 'B', code: 'DUP' } });
    const renamed = await request(app).put(`/api/v1/projects/${a.id}`).set(auth).send({ name: 'A2', code: 'DUP' });
    expect(renamed.status).toBe(200);
    expect(renamed.body.data.name).toBe('A2');
    expect((await request(app).put(`/api/v1/projects/${a.id}`).set(auth).send({ code: 'NEW' })).status).toBe(200);
    expect((await request(app).put(`/api/v1/projects/${a.id}`).set(auth).send({ code: 'dup' })).status).toBe(409);
  });

  it('is enforced on template apply', async () => {
    const { auth } = await loginAs(app, 'project_manager');
    await createProject(auth, { code: 'T-1' });
    const template = await prisma.template.create({ data: { name: 'Base', tasks: [{ name: 'X' }], milestones: [] } });
    const res = await request(app).post(`/api/v1/templates/${template.id}/apply`).set(auth).send({ name: 'Nuovo', code: 't-1' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('PROJECT_CODE_EXISTS');
    expect(await prisma.project.count()).toBe(1);
    expect(await prisma.task.count()).toBe(0);
  });

  it('is enforced on import: collisions with existing or repeated codes roll back everything', async () => {
    const { auth } = await loginAs(app, 'admin');
    await prisma.project.create({ data: { name: 'Esistente', code: 'EX-1' } });
    const post = (projects: unknown[]) =>
      request(app).post('/api/v1/import').set(auth).send({ format: 'pjplan-export', version: 1, projects });
    const existing = await post([{ id: 1, name: 'Nuovo', code: 'ex-1' }]);
    expect(existing.status).toBe(409);
    expect(existing.body.error.code).toBe('PROJECT_CODE_EXISTS');
    const repeated = await post([
      { id: 1, name: 'A', code: 'N-1' },
      { id: 2, name: 'B', code: 'n-1 ' },
    ]);
    expect(repeated.status).toBe(409);
    expect(await prisma.project.count()).toBe(1);
    const ok = await post([
      { id: 1, name: 'A', code: 'N-1', client_code: 'CC' },
      { id: 2, name: 'B', code: '' },
      { id: 3, name: 'C', code: null, start_date: '2027-01-01' },
    ]);
    expect(ok.status).toBe(201);
    expect(await prisma.project.findFirstOrThrow({ where: { name: 'A' } })).toMatchObject({ code: 'N-1', clientCode: 'CC' });
  });
});

describe('POST /projects/:id/copy', () => {
  async function sourceProject() {
    const pm = await user(USERS.project_manager);
    const type = await createResourceType();
    const resource = await createResource(type.id);
    const client = await prisma.client.create({ data: { name: 'ACME' } });
    const address = await prisma.clientAddress.create({ data: { clientId: client.id, address: 'Via Roma 1' } });
    const project = await prisma.project.create({
      data: {
        name: 'Linea 1',
        code: 'L-1',
        clientCode: 'CL-1',
        description: 'Descrizione',
        notes: 'Note',
        generalInfo: '# Info',
        clientId: client.id,
        projectManagerId: pm.id,
        status: 'closed',
      },
    });
    const revision = await prisma.projectRevision.create({ data: { projectId: project.id, code: 'A', title: 'Rev A' } });
    const milestone = await prisma.milestone.create({ data: { projectId: project.id, name: 'Consegna', date: new Date('2027-06-01'), completed: true } });
    const first = await prisma.task.create({
      data: {
        projectId: project.id,
        revisionId: revision.id,
        taskOwnerId: pm.id,
        name: 'Progetto',
        description: 'Desc task',
        notes: 'Note task',
        plannedHours: 40,
        loggedHours: 30,
        remainingHours: 10,
        completionPct: 75,
        status: 'completed',
        locationType: 'cliente',
        addressId: address.id,
        linkedMilestoneId: milestone.id,
        saturdayWork: true,
        startDate: new Date('2027-03-01'),
        dueDate: new Date('2027-03-31'),
        sortOrder: 0,
      },
    });
    const second = await prisma.task.create({
      data: { projectId: project.id, name: 'Posa', plannedHours: 16, remainingHours: 16, sortOrder: 1 },
    });
    await prisma.taskLink.create({ data: { taskId: second.id, linkedTaskId: first.id, kind: 'start' } });
    await prisma.taskLink.create({ data: { taskId: first.id, linkedTaskId: second.id, kind: 'end' } });
    const slot = await prisma.allocationSlot.create({
      data: {
        taskId: first.id,
        resourceId: resource.id,
        startDate: new Date('2027-03-01'),
        endDate: new Date('2027-03-05'),
        allocatedHours: 20,
        overtimeHoursPerDay: 2,
        allowSaturday: true,
        notes: 'turno',
      },
    });
    await prisma.timeLog.create({ data: { taskId: first.id, resourceId: resource.id, slotId: slot.id, date: new Date('2027-03-01'), hours: 30, createdBy: pm.id } });
    const comment = await prisma.taskComment.create({ data: { taskId: first.id, authorId: pm.id, content: 'ciao' } });
    await prisma.attachment.create({ data: { projectId: project.id, taskId: first.id, title: 'Schema', uploadedBy: pm.id } });
    return { project, first, second, milestone, revision, comment, resource, address };
  }

  it('copies revisions, milestones and tasks with hours reset and remapped links', async () => {
    const { project, address } = await sourceProject();
    const { auth } = await loginAs(app, 'project_manager');
    const res = await request(app)
      .post(`/api/v1/projects/${project.id}/copy`)
      .set(auth)
      .send({ name: 'Linea 1 (copia)', code: 'L-2', client_code: 'CL-2' });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      name: 'Linea 1 (copia)',
      code: 'L-2',
      client_code: 'CL-2',
      status: 'open',
      client_id: project.clientId,
      project_manager_id: project.projectManagerId,
      description: 'Descrizione',
      notes: 'Note',
      general_info: '# Info',
      planned_hours: 56,
      logged_hours: 0,
      remaining_hours: 56,
      start_date: '2027-03-01',
      end_date: '2027-06-01',
    });
    const copyId = res.body.data.id as number;
    expect(copyId).not.toBe(project.id);

    const tasks = await prisma.task.findMany({ where: { projectId: copyId }, orderBy: { sortOrder: 'asc' }, include: { links: true } });
    expect(tasks).toHaveLength(2);
    const [first, second] = tasks;
    expect(first).toMatchObject({
      name: 'Progetto',
      description: 'Desc task',
      notes: 'Note task',
      plannedHours: 40,
      loggedHours: 0,
      remainingHours: 40,
      completionPct: 0,
      status: 'open',
      locationType: 'cliente',
      addressId: address.id,
      saturdayWork: true,
    });
    expect(first.taskOwnerId).not.toBeNull();
    const revision = await prisma.projectRevision.findFirstOrThrow({ where: { projectId: copyId } });
    const milestone = await prisma.milestone.findFirstOrThrow({ where: { projectId: copyId } });
    expect(revision).toMatchObject({ code: 'A', title: 'Rev A' });
    expect(milestone).toMatchObject({ name: 'Consegna', completed: true });
    expect(first.revisionId).toBe(revision.id);
    expect(first.linkedMilestoneId).toBe(milestone.id);
    // i collegamenti puntano ai task copiati, mai a quelli dell'originale
    expect(first.links).toEqual([expect.objectContaining({ linkedTaskId: second.id, kind: 'end' })]);
    expect(second.links).toEqual([expect.objectContaining({ linkedTaskId: first.id, kind: 'start' })]);

    // senza consuntivi, commenti, allegati e (di default) slot
    expect(await prisma.timeLog.count({ where: { task: { projectId: copyId } } })).toBe(0);
    expect(await prisma.taskComment.count({ where: { task: { projectId: copyId } } })).toBe(0);
    expect(await prisma.attachment.count({ where: { projectId: copyId } })).toBe(0);
    expect(await prisma.allocationSlot.count({ where: { task: { projectId: copyId } } })).toBe(0);

    // l'originale non cambia
    const original = await request(app).get(`/api/v1/projects/${project.id}`).set(auth);
    expect(original.body.data).toMatchObject({ status: 'closed', logged_hours: 30, code: 'L-1', client_code: 'CL-1' });
    expect(await prisma.taskLink.count()).toBe(4);
  });

  it('copies the allocation slots only on request', async () => {
    const { project, first, resource } = await sourceProject();
    const { auth } = await loginAs(app, 'project_manager');
    const res = await request(app)
      .post(`/api/v1/projects/${project.id}/copy`)
      .set(auth)
      .send({ name: 'Con slot', code: 'L-3', include_slots: true });
    expect(res.status).toBe(201);
    const slots = await prisma.allocationSlot.findMany({ where: { task: { projectId: res.body.data.id } } });
    expect(slots).toHaveLength(1);
    expect(slots[0]).toMatchObject({
      resourceId: resource.id,
      allocatedHours: 20,
      overtimeHoursPerDay: 2,
      allowSaturday: true,
      notes: 'turno',
    });
    expect(slots[0].taskId).not.toBe(first.id);
    expect(res.body.data.client_code).toBeNull();
    const copiedTask = await request(app).get(`/api/v1/projects/${res.body.data.id}/tasks`).set(auth);
    expect(copiedTask.body.data[0]).toMatchObject({ allocated_hours: 20, logged_hours: 0 });
    expect(await prisma.timeLog.count()).toBe(1);
  });

  it('enforces code uniqueness, rolls back, validates and checks permissions', async () => {
    const { project } = await sourceProject();
    const { auth } = await loginAs(app, 'project_manager');
    const url = `/api/v1/projects/${project.id}/copy`;
    const clash = await request(app).post(url).set(auth).send({ name: 'X', code: 'l-1' });
    expect(clash.status).toBe(409);
    expect(clash.body.error.code).toBe('PROJECT_CODE_EXISTS');
    expect(await prisma.project.count()).toBe(1);
    expect(await prisma.task.count()).toBe(2);

    // codice vuoto: consentito, il codice non viene copiato
    const blank = await request(app).post(url).set(auth).send({ name: 'Senza codice' });
    expect(blank.status).toBe(201);
    expect(blank.body.data.code).toBeNull();

    expect((await request(app).post(url).set(auth).send({})).status).toBe(400);
    expect((await request(app).post('/api/v1/projects/9999/copy').set(auth).send({ name: 'X' })).status).toBe(404);
    const { auth: dm } = await loginAs(app, 'department_manager');
    expect((await request(app).post(url).set(dm).send({ name: 'X' })).status).toBe(403);
    expect((await request(app).post(url).send({ name: 'X' })).status).toBe(401);

    // copiare gli slot richiede anche la creazione di allocation_slots
    await prisma.rolePermission.update({
      where: { role_resourceKey: { role: 'project_manager', resourceKey: 'allocation_slots' } },
      data: { canCreate: false },
    });
    expect((await request(app).post(url).set(auth).send({ name: 'Y', include_slots: true })).status).toBe(403);
    expect((await request(app).post(url).set(auth).send({ name: 'Y' })).status).toBe(201);
  });
});

describe('GET /projects/:id/resources', () => {
  async function fixture() {
    const pm = await user(USERS.project_manager);
    const type = await createResourceType('Elettricista');
    const mario = await createResource(type.id, { firstName: 'Mario' });
    const anna = await createResource(type.id, { firstName: 'Anna' });
    const luca = await createResource(type.id, { firstName: 'Luca' });
    await prisma.resource.update({ where: { id: mario.id }, data: { roleLabel: 'Capo squadra' } });
    const project = await prisma.project.create({ data: { name: 'P' } });
    const other = await prisma.project.create({ data: { name: 'Altro' } });
    const t1 = await prisma.task.create({ data: { projectId: project.id, name: 'Cablaggio', sortOrder: 0 } });
    const t2 = await prisma.task.create({ data: { projectId: project.id, name: 'Collaudo', sortOrder: 1 } });
    const foreign = await prisma.task.create({ data: { projectId: other.id, name: 'Esterno' } });
    const slot = (taskId: number, resourceId: number, hours: number) =>
      prisma.allocationSlot.create({
        data: { taskId, resourceId, startDate: new Date('2027-03-01'), endDate: new Date('2027-03-05'), allocatedHours: hours },
      });
    const log = (taskId: number, resourceId: number, hours: number) =>
      prisma.timeLog.create({ data: { taskId, resourceId, date: new Date('2027-03-01'), hours, createdBy: pm.id } });
    await slot(t1.id, mario.id, 20);
    await slot(t2.id, mario.id, 10);
    await log(t1.id, mario.id, 6);
    await log(t1.id, mario.id, 2.5);
    await log(t2.id, mario.id, 1);
    await slot(t1.id, anna.id, 8); // solo slot: ore consuntivate 0
    await log(foreign.id, luca.id, 9); // altro progetto: escluso
    return { project, mario, anna, luca, t1, t2 };
  }

  it('lists contributing resources with logged and allocated hours and their tasks', async () => {
    const { project, mario, anna, t1, t2 } = await fixture();
    const { auth } = await loginAs(app, 'project_manager');
    const res = await request(app).get(`/api/v1/projects/${project.id}/resources`).set(auth);
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([
      {
        resource_id: mario.id,
        first_name: 'Mario',
        last_name: 'Rossi',
        resource_type_id: mario.resourceTypeId,
        resource_type_name: 'Elettricista',
        role_label: 'Capo squadra',
        logged_hours: 9.5,
        allocated_hours: 30,
        tasks: [
          { task_id: t1.id, name: 'Cablaggio', logged_hours: 8.5, allocated_hours: 20 },
          { task_id: t2.id, name: 'Collaudo', logged_hours: 1, allocated_hours: 10 },
        ],
      },
      expect.objectContaining({
        resource_id: anna.id,
        logged_hours: 0,
        allocated_hours: 8,
        tasks: [{ task_id: t1.id, name: 'Cablaggio', logged_hours: 0, allocated_hours: 8 }],
      }),
    ]);
  });

  it('returns an empty list for a project without contributors and 404 for unknown projects', async () => {
    const { auth } = await loginAs(app, 'project_manager');
    const empty = await prisma.project.create({ data: { name: 'Vuoto' } });
    expect((await request(app).get(`/api/v1/projects/${empty.id}/resources`).set(auth)).body.data).toEqual([]);
    expect((await request(app).get('/api/v1/projects/9999/resources').set(auth)).status).toBe(404);
    expect((await request(app).get(`/api/v1/projects/${empty.id}/resources`)).status).toBe(401);
  });

  it('respects permissions: hours need time_logs/allocation_slots read, own scope limits the rows', async () => {
    const { project, mario, anna } = await fixture();

    // senza lettura dei time_logs le ore consuntivate sono null; senza risorse: 403
    await prisma.rolePermission.update({
      where: { role_resourceKey: { role: 'project_manager', resourceKey: 'time_logs' } },
      data: { canRead: false },
    });
    const { auth } = await loginAs(app, 'project_manager');
    const noLogs = await request(app).get(`/api/v1/projects/${project.id}/resources`).set(auth);
    expect(noLogs.body.data[0]).toMatchObject({ logged_hours: null, allocated_hours: 30 });
    expect(noLogs.body.data[0].tasks[0].logged_hours).toBeNull();
    await prisma.rolePermission.update({
      where: { role_resourceKey: { role: 'project_manager', resourceKey: 'allocation_slots' } },
      data: { canRead: false },
    });
    expect((await request(app).get(`/api/v1/projects/${project.id}/resources`).set(auth)).status).toBe(403);

    // ruolo resource (scope own): solo la propria riga
    const { auth: own } = await loginAs(app, 'resource');
    const unlinked = await request(app).get(`/api/v1/projects/${project.id}/resources`).set(own);
    expect(unlinked.body.data).toEqual([]);
    await linkUserToResource('resource', anna.id);
    const linked = await request(app).get(`/api/v1/projects/${project.id}/resources`).set(own);
    expect(linked.body.data.map((r: { resource_id: number }) => r.resource_id)).toEqual([anna.id]);
    expect(linked.body.data[0].resource_id).not.toBe(mario.id);
  });
});
