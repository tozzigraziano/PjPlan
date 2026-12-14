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
  USERS,
} from './helpers';

const app = buildApp();

beforeEach(resetDb);
afterAll(() => prisma.$disconnect());

// 2027-03-01 è lunedì
async function fixture(plannedHours = 80) {
  const type = await createResourceType();
  const resource = await createResource(type.id);
  const client = await prisma.client.create({ data: { name: 'ACME' } });
  const address = await prisma.clientAddress.create({ data: { clientId: client.id, address: 'Via Roma 1' } });
  const project = await prisma.project.create({ data: { name: 'Impianto', clientId: client.id } });
  const task = await prisma.task.create({
    data: { projectId: project.id, name: 'Montaggio', plannedHours, remainingHours: plannedHours },
  });
  const { auth } = await loginAs(app, 'admin');
  return { type, resource, client, address, project, task, auth, slotsUrl: `/api/v1/tasks/${task.id}/slots` };
}

const codes = (warnings: { code: string }[]) => warnings.map((w) => w.code);

describe('allocation slots: hours returned to the task', () => {
  it('recomputes allocated/unallocated hours on create, shorten, move, explicit hours and delete', async () => {
    const { resource, task, auth, slotsUrl } = await fixture();

    const created = await request(app)
      .post(slotsUrl)
      .set(auth)
      .send({ resource_id: resource.id, start_date: '2027-03-01', end_date: '2027-03-05', allocated_hours: 40 });
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({
      slot: { allocated_hours: 40, load_pct: 100, start_date: '2027-03-01', end_date: '2027-03-05' },
      task: { planned_hours: 80, allocated_hours: 40, unallocated_hours: 40 },
      usable_days: 5,
      capacity_hours: 40,
      warnings: [],
    });
    const slotId = created.body.data.slot.id as number;

    const log = await request(app)
      .post(`/api/v1/tasks/${task.id}/time-logs`)
      .set(auth)
      .send({ resource_id: resource.id, slot_id: slotId, date: '2027-03-01', hours: 6 });
    expect(log.status).toBe(201);

    // accorciato a lun-mer senza indicare le ore: riscalato a 3 giorni x 8 h, 16 h tornano non assegnate
    const shortened = await request(app).put(`${slotsUrl}/${slotId}`).set(auth).send({ end_date: '2027-03-03' });
    expect(shortened.status).toBe(200);
    expect(shortened.body.data.slot.allocated_hours).toBe(24);
    expect(shortened.body.data.task).toMatchObject({ allocated_hours: 24, unallocated_hours: 56, logged_hours: 6 });

    // spostato alla settimana successiva: stessa capacità, stesse ore
    const moved = await request(app)
      .put(`${slotsUrl}/${slotId}`)
      .set(auth)
      .send({ start_date: '2027-03-08', end_date: '2027-03-10' });
    expect(moved.body.data.slot).toMatchObject({ start_date: '2027-03-08', allocated_hours: 24 });

    const explicit = await request(app).put(`${slotsUrl}/${slotId}`).set(auth).send({ allocated_hours: 10 });
    expect(explicit.body.data.task).toMatchObject({ allocated_hours: 10, unallocated_hours: 70 });
    expect((await request(app).get(`/api/v1/tasks/${task.id}`).set(auth)).body.data.allocated_hours).toBe(10);

    const deleted = await request(app).delete(`${slotsUrl}/${slotId}`).set(auth);
    expect(deleted.status).toBe(200);
    expect(deleted.body.data.task).toMatchObject({ allocated_hours: 0, unallocated_hours: 80, logged_hours: 6 });

    // le ore consuntivate restano, scollegate dallo slot
    const logs = await request(app).get(`/api/v1/tasks/${task.id}/time-logs`).set(auth);
    expect(logs.body.data).toEqual([expect.objectContaining({ hours: 6, slot_id: null })]);
  });

  it('rejects hours above the slot capacity and slots that end before they start', async () => {
    const { resource, auth, slotsUrl } = await fixture();
    const over = await request(app)
      .post(slotsUrl)
      .set(auth)
      .send({ resource_id: resource.id, start_date: '2027-03-01', end_date: '2027-03-05', allocated_hours: 41 });
    expect(over.status).toBe(422);
    expect(over.body.error.code).toBe('CAPACITY_EXCEEDED');
    const reversed = await request(app)
      .post(slotsUrl)
      .set(auth)
      .send({ resource_id: resource.id, start_date: '2027-03-05', end_date: '2027-03-01', allocated_hours: 8 });
    expect(reversed.body.error.code).toBe('INVALID_DATE_RANGE');
    expect(await prisma.allocationSlot.count()).toBe(0);
  });
});

describe('allocation slots: working days, holidays and availability', () => {
  it('allows weekend work per slot (or by task default) without changing the resource working days', async () => {
    const { resource, task, auth, slotsUrl } = await fixture();
    const weekend = { resource_id: resource.id, start_date: '2027-03-06', end_date: '2027-03-07', allocated_hours: 8 };

    const refused = await request(app).post(slotsUrl).set(auth).send(weekend);
    expect(refused.status).toBe(422);
    expect(refused.body.error.code).toBe('NO_USABLE_DAYS');

    const saturday = await request(app).post(slotsUrl).set(auth).send({ ...weekend, allow_saturday: true });
    expect(saturday.status).toBe(201);
    expect(saturday.body.data).toMatchObject({ usable_days: 1, capacity_hours: 8 });
    const res = await request(app).get(`/api/v1/resources/${resource.id}`).set(auth);
    expect(res.body.data.working_days).toEqual([1, 2, 3, 4, 5]);

    await request(app).put(`/api/v1/tasks/${task.id}`).set(auth).send({ sunday_work: true });
    const sunday = await request(app)
      .post(slotsUrl)
      .set(auth)
      .send({ ...weekend, start_date: '2027-03-14', end_date: '2027-03-14' });
    expect(sunday.status).toBe(201);
    expect(sunday.body.data.slot).toMatchObject({ allow_sunday: true, allow_saturday: false });
  });

  it('excludes national and local holidays unless allow_holidays', async () => {
    const { resource, auth, slotsUrl } = await fixture();
    // 2027-06-02 (mercoledì): Festa della Repubblica
    const week = { resource_id: resource.id, start_date: '2027-05-31', end_date: '2027-06-04' };
    const over = await request(app).post(slotsUrl).set(auth).send({ ...week, allocated_hours: 40 });
    expect(over.body.error.code).toBe('CAPACITY_EXCEEDED');

    const check = (body: object) => request(app).post('/api/v1/utils/check-conflicts').set(auth).send({ ...week, ...body });
    expect((await check({})).body.data).toMatchObject({ usable_days: 4, capacity_hours: 32, errors: [] });
    expect((await check({ allow_holidays: true })).body.data).toMatchObject({ usable_days: 5, capacity_hours: 40 });

    const local = await request(app).post('/api/v1/holidays/local').set(auth).send({ date: '2027-06-03', name: 'Patrono' });
    expect(local.status).toBe(201);
    expect((await check({})).body.data.usable_days).toBe(3);
    const ok = await request(app).post(slotsUrl).set(auth).send({ ...week, allocated_hours: 24 });
    expect(ok.status).toBe(201);
  });

  it('blocks client-site slots on travel-block days and handles absences', async () => {
    const { resource, task, address, auth, slotsUrl } = await fixture();
    const block = await request(app)
      .post(`/api/v1/resources/${resource.id}/travel-blocks`)
      .set(auth)
      .send({ start_date: '2027-03-03', end_date: '2027-03-03', notes: 'Nessuna trasferta' });
    expect(block.status).toBe(201);
    const week = { resource_id: resource.id, start_date: '2027-03-01', end_date: '2027-03-05', allocated_hours: 16 };

    // in sede il blocco trasferte non conta
    expect((await request(app).post(slotsUrl).set(auth).send(week)).status).toBe(201);
    await prisma.allocationSlot.deleteMany();

    await request(app)
      .put(`/api/v1/tasks/${task.id}`)
      .set(auth)
      .send({ location_type: 'cliente', address_id: address.id });
    const blocked = await request(app).post(slotsUrl).set(auth).send(week);
    expect(blocked.status).toBe(422);
    expect(blocked.body.error.code).toBe('TRAVEL_BLOCKED');

    await request(app)
      .post(`/api/v1/resources/${resource.id}/absences`)
      .set(auth)
      .send({ start_date: '2027-03-15', end_date: '2027-03-16', type: 'ferie' });
    const partial = await request(app)
      .post(slotsUrl)
      .set(auth)
      .send({ ...week, start_date: '2027-03-15', end_date: '2027-03-19', allocated_hours: 24 });
    expect(partial.status).toBe(201);
    expect(partial.body.data.usable_days).toBe(3);
    expect(codes(partial.body.data.warnings)).toEqual(['ABSENCE_OVERLAP']);

    const unavailable = await request(app)
      .post(slotsUrl)
      .set(auth)
      .send({ ...week, start_date: '2027-03-15', end_date: '2027-03-16', allocated_hours: 4 });
    expect(unavailable.status).toBe(422);
    expect(unavailable.body.error.code).toBe('RESOURCE_UNAVAILABLE');
  });

  it('saves overlapping/overloading slots with warnings and previews them via check-conflicts', async () => {
    const { resource, project, auth, slotsUrl } = await fixture();
    const other = await prisma.task.create({ data: { projectId: project.id, name: 'Collaudo', plannedHours: 10 } });
    const first = await request(app)
      .post(slotsUrl)
      .set(auth)
      .send({ resource_id: resource.id, start_date: '2027-03-01', end_date: '2027-03-05', allocated_hours: 40 });

    const second = await request(app)
      .post(`/api/v1/tasks/${other.id}/slots`)
      .set(auth)
      .send({ resource_id: resource.id, start_date: '2027-03-03', end_date: '2027-03-05', allocated_hours: 12 });
    expect(second.status).toBe(201);
    expect(codes(second.body.data.warnings)).toEqual(['RESOURCE_OVERLOAD', 'TASK_OVER_ALLOCATED']);
    expect(second.body.data.warnings[0].slot_ids).toEqual([first.body.data.slot.id]);
    expect(second.body.data.task).toMatchObject({ allocated_hours: 12, unallocated_hours: 0 });

    const preview = await request(app)
      .post('/api/v1/utils/check-conflicts')
      .set(auth)
      .send({ resource_id: resource.id, start_date: '2027-03-01', end_date: '2027-03-05', exclude_slot_id: first.body.data.slot.id });
    expect(preview.status).toBe(200);
    expect(preview.body.data).toMatchObject({ allocated_hours: 40, capacity_hours: 40, errors: [] });
    expect(codes(preview.body.data.warnings)).toEqual(['RESOURCE_OVERLOAD']);
  });

  it('does not warn nor notify when slots overlap within the resource capacity', async () => {
    const { resource, project, auth, slotsUrl } = await fixture();
    const other = await prisma.task.create({ data: { projectId: project.id, name: 'Collaudo', plannedHours: 20 } });
    await request(app)
      .post(slotsUrl)
      .set(auth)
      .send({ resource_id: resource.id, start_date: '2027-03-01', end_date: '2027-03-05', allocated_hours: 20 });
    const second = await request(app)
      .post(`/api/v1/tasks/${other.id}/slots`)
      .set(auth)
      .send({ resource_id: resource.id, start_date: '2027-03-01', end_date: '2027-03-05', allocated_hours: 20 });
    expect(second.status).toBe(201);
    expect(second.body.data.warnings).toEqual([]);
    expect(await prisma.notification.count({ where: { type: 'assignment_conflict' } })).toBe(0);

    const warnings = await request(app).get('/api/v1/utils/warnings?from=2027-03-01&days=14').set(auth);
    expect(warnings.body.data.slot_conflicts).toEqual([]);

    // un'ora in più al giorno (somma 9 > 8) è invece un sovraccarico notificato
    const third = await request(app)
      .post(`/api/v1/tasks/${other.id}/slots`)
      .set(auth)
      .send({ resource_id: resource.id, start_date: '2027-03-01', end_date: '2027-03-01', allocated_hours: 1 });
    expect(codes(third.body.data.warnings)).toContain('RESOURCE_OVERLOAD');
  });

  it('allocates overtime on a slot, raising its capacity and the overload threshold of the resource', async () => {
    const { resource, project, auth, slotsUrl } = await fixture();
    const noOvertime = await request(app)
      .post(slotsUrl)
      .set(auth)
      .send({ resource_id: resource.id, start_date: '2027-03-01', end_date: '2027-03-05', allocated_hours: 50 });
    expect(noOvertime.status).toBe(422);
    expect(noOvertime.body.error.code).toBe('CAPACITY_EXCEEDED');

    const created = await request(app).post(slotsUrl).set(auth).send({
      resource_id: resource.id,
      start_date: '2027-03-01',
      end_date: '2027-03-05',
      allocated_hours: 50,
      overtime_hours_per_day: 2,
    });
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({
      slot: { allocated_hours: 50, overtime_hours_per_day: 2 },
      usable_days: 5,
      capacity_hours: 50,
      normal_capacity_hours: 40,
      overtime_hours: 10,
      warnings: [],
    });
    const slotId = created.body.data.slot.id as number;

    // 10 h/giorno = 8 normali + 2 di straordinario dichiarato: nessun sovraccarico
    const warnings = await request(app).get('/api/v1/utils/warnings?from=2027-03-01&days=14').set(auth);
    expect(warnings.body.data.slot_conflicts).toEqual([]);

    // accorciando lo slot le ore si riscalano mantenendo il rapporto ore/capacità (10 h per giorno utile)
    const shortened = await request(app).put(`${slotsUrl}/${slotId}`).set(auth).send({ end_date: '2027-03-03' });
    expect(shortened.body.data.slot.allocated_hours).toBe(30);
    // togliere lo straordinario riscala le ore alla capacità normale (8 h per giorno utile)
    const removed = await request(app).put(`${slotsUrl}/${slotId}`).set(auth).send({ overtime_hours_per_day: 0 });
    expect(removed.body.data.slot).toMatchObject({ overtime_hours_per_day: 0, allocated_hours: 24 });

    // lo straordinario è limitato: capacità normale + straordinario <= 24 ore al giorno
    const tooMuch = await request(app).put(`${slotsUrl}/${slotId}`).set(auth).send({ overtime_hours_per_day: 17 });
    expect(tooMuch.status).toBe(422);
    expect(tooMuch.body.error.code).toBe('INVALID_OVERTIME');
    expect((await request(app).put(`${slotsUrl}/${slotId}`).set(auth).send({ overtime_hours_per_day: -1 })).status).toBe(400);

    const other = await prisma.task.create({ data: { projectId: project.id, name: 'Collaudo', plannedHours: 20 } });
    const preview = await request(app).post('/api/v1/utils/check-conflicts').set(auth).send({
      resource_id: resource.id,
      start_date: '2027-03-01',
      end_date: '2027-03-03',
      allocated_hours: 30,
      overtime_hours_per_day: 2,
      task_id: other.id,
      exclude_slot_id: slotId,
    });
    expect(preview.body.data).toMatchObject({ capacity_hours: 30, normal_capacity_hours: 24, overtime_hours: 6, errors: [] });
  });

  it('refuses new or changed slots on completed tasks but still allows freeing the calendar', async () => {
    const { resource, task, auth, slotsUrl } = await fixture();
    const slot = await request(app)
      .post(slotsUrl)
      .set(auth)
      .send({ resource_id: resource.id, start_date: '2027-03-01', end_date: '2027-03-02', allocated_hours: 16 });
    const completed = await request(app).put(`/api/v1/tasks/${task.id}`).set(auth).send({ status: 'completed' });
    expect(completed.body.data).toMatchObject({ status: 'completed', remaining_hours: 0 });

    const create = await request(app)
      .post(slotsUrl)
      .set(auth)
      .send({ resource_id: resource.id, start_date: '2027-03-03', end_date: '2027-03-03', allocated_hours: 8 });
    expect(create.status).toBe(409);
    expect(create.body.error.code).toBe('TASK_NOT_EDITABLE');
    expect((await request(app).put(`${slotsUrl}/${slot.body.data.slot.id}`).set(auth).send({ notes: 'x' })).status).toBe(409);
    const log = await request(app)
      .post(`/api/v1/tasks/${task.id}/time-logs`)
      .set(auth)
      .send({ resource_id: resource.id, date: '2027-03-01', hours: 2 });
    expect(log.body.error.code).toBe('TASK_NOT_EDITABLE');
    expect((await request(app).delete(`${slotsUrl}/${slot.body.data.slot.id}`).set(auth)).status).toBe(200);

    const reopened = await request(app).put(`/api/v1/tasks/${task.id}`).set(auth).send({ status: 'open' });
    expect(reopened.body.data.remaining_hours).toBe(80);
  });
});

describe('time logs', () => {
  it('recalculates logged/remaining/completion on every change and never blocks excess hours', async () => {
    const { resource, task, auth } = await fixture();
    const url = `/api/v1/tasks/${task.id}/time-logs`;

    const first = await request(app).post(url).set(auth).send({ resource_id: resource.id, date: '2027-03-01', hours: 10 });
    expect(first.status).toBe(201);
    expect(first.body.data.time_log).toMatchObject({ hours: 10, date: '2027-03-01', resource_id: resource.id });
    expect(first.body.data.task).toMatchObject({ logged_hours: 10, remaining_hours: 70, completion_pct: 13 });
    const firstId = first.body.data.time_log.id as number;

    const updated = await request(app).put(`${url}/${firstId}`).set(auth).send({ hours: 20 });
    expect(updated.body.data.task).toMatchObject({ logged_hours: 20, remaining_hours: 60, completion_pct: 25 });

    const replanned = await request(app).put(`/api/v1/tasks/${task.id}`).set(auth).send({ planned_hours: 30 });
    expect(replanned.body.data).toMatchObject({ planned_hours: 30, remaining_hours: 10, completion_pct: 67 });

    const excess = await request(app).post(url).set(auth).send({ resource_id: resource.id, date: '2027-03-02', hours: 15 });
    expect(excess.status).toBe(201);
    expect(excess.body.data.task).toMatchObject({
      logged_hours: 35,
      remaining_hours: 0,
      completion_pct: 100,
      over_planned: true,
      excess_hours: 5,
    });

    const removed = await request(app).delete(`${url}/${firstId}`).set(auth);
    expect(removed.body.data.task).toMatchObject({ logged_hours: 15, remaining_hours: 15, completion_pct: 50, over_planned: false });
    const stored = await prisma.task.findUniqueOrThrow({ where: { id: task.id } });
    expect(stored).toMatchObject({ loggedHours: 15, remainingHours: 15, completionPct: 50 });
  });

  it('validates hours, resource and slot', async () => {
    const { resource, project, auth } = await fixture();
    const other = await prisma.task.create({ data: { projectId: project.id, name: 'Altro' } });
    const slot = await prisma.allocationSlot.create({
      data: {
        taskId: other.id,
        resourceId: resource.id,
        startDate: new Date('2027-03-01'),
        endDate: new Date('2027-03-01'),
        allocatedHours: 8,
      },
    });
    const url = `/api/v1/tasks/${other.id}/time-logs`;
    const send = (body: object) =>
      request(app).post(url).set(auth).send({ resource_id: resource.id, date: '2027-03-01', ...body });
    expect((await send({ hours: 0 })).status).toBe(400);
    expect((await send({ hours: 24.5 })).status).toBe(400);
    expect((await send({ hours: 2, resource_id: 999 })).body.error.code).toBe('INVALID_RESOURCE');

    const firstTask = await prisma.task.findFirstOrThrow({ where: { name: 'Montaggio' } });
    const wrongSlot = await request(app)
      .post(`/api/v1/tasks/${firstTask.id}/time-logs`)
      .set(auth)
      .send({ resource_id: resource.id, slot_id: slot.id, date: '2027-03-01', hours: 2 });
    expect(wrongSlot.status).toBe(422);
    expect(wrongSlot.body.error.code).toBe('INVALID_SLOT');
    expect((await send({ hours: 2, slot_id: slot.id })).status).toBe(201);
  });

  it("restricts the resource role to its own resource (data_scope 'own')", async () => {
    const { type, resource, task, auth } = await fixture();
    const colleague = await createResource(type.id, { firstName: 'Luca' });
    await linkUserToResource('resource', resource.id);
    const me = await loginAs(app, 'resource');
    const url = `/api/v1/tasks/${task.id}/time-logs`;

    const own = await request(app).post(url).set(me.auth).send({ date: '2027-03-01', hours: 3 });
    expect(own.status).toBe(201);
    const user = await prisma.user.findUniqueOrThrow({ where: { email: USERS.resource } });
    expect(own.body.data.time_log).toMatchObject({ resource_id: resource.id, created_by: user.id });

    const foreign = await request(app).post(url).set(me.auth).send({ resource_id: colleague.id, date: '2027-03-01', hours: 3 });
    expect(foreign.status).toBe(403);
    expect(foreign.body.error.code).toBe('OUT_OF_SCOPE');

    const byAdmin = await request(app).post(url).set(auth).send({ resource_id: colleague.id, date: '2027-03-01', hours: 1 });
    expect((await request(app).put(`${url}/${byAdmin.body.data.time_log.id}`).set(me.auth).send({ hours: 2 })).status).toBe(403);
    const visible = await request(app).get(url).set(me.auth);
    expect(visible.body.data.map((log: { resource_id: number }) => log.resource_id)).toEqual([resource.id]);

    const slot = await request(app)
      .post(`/api/v1/tasks/${task.id}/slots`)
      .set(me.auth)
      .send({ resource_id: resource.id, start_date: '2027-03-01', end_date: '2027-03-01', allocated_hours: 8 });
    expect(slot.status).toBe(403);
  });
});

describe('closed projects', () => {
  it('block changes to the project, its tasks, slots, time logs, revisions and milestones until reopened', async () => {
    const { resource, project, task, auth, slotsUrl } = await fixture();
    const slot = await request(app)
      .post(slotsUrl)
      .set(auth)
      .send({ resource_id: resource.id, start_date: '2027-03-01', end_date: '2027-03-01', allocated_hours: 8 });
    const log = await request(app)
      .post(`/api/v1/tasks/${task.id}/time-logs`)
      .set(auth)
      .send({ resource_id: resource.id, date: '2027-03-01', hours: 1 });
    const slotUrl = `${slotsUrl}/${slot.body.data.slot.id}`;
    const logUrl = `/api/v1/tasks/${task.id}/time-logs/${log.body.data.time_log.id}`;
    const projectUrl = `/api/v1/projects/${project.id}`;

    const closed = await request(app).put(projectUrl).set(auth).send({ status: 'closed' });
    expect(closed.status).toBe(200);
    expect(closed.body.data.status).toBe('closed');

    const attempts = [
      () => request(app).put(projectUrl).set(auth).send({ name: 'Rinominato' }),
      () => request(app).delete(projectUrl).set(auth),
      () => request(app).put(`/api/v1/tasks/${task.id}`).set(auth).send({ planned_hours: 10 }),
      () => request(app).delete(`/api/v1/tasks/${task.id}`).set(auth),
      () => request(app).post(`/api/v1/tasks/${task.id}/copy`).set(auth).send({}),
      () => request(app).post(`${projectUrl}/tasks`).set(auth).send({ name: 'Nuovo' }),
      () =>
        request(app)
          .post(slotsUrl)
          .set(auth)
          .send({ resource_id: resource.id, start_date: '2027-03-02', end_date: '2027-03-02', allocated_hours: 8 }),
      () => request(app).put(slotUrl).set(auth).send({ allocated_hours: 4 }),
      () => request(app).delete(slotUrl).set(auth),
      () =>
        request(app)
          .post(`/api/v1/tasks/${task.id}/time-logs`)
          .set(auth)
          .send({ resource_id: resource.id, date: '2027-03-02', hours: 1 }),
      () => request(app).put(logUrl).set(auth).send({ hours: 2 }),
      () => request(app).delete(logUrl).set(auth),
      () => request(app).post(`${projectUrl}/revisions`).set(auth).send({ code: 'B' }),
      () => request(app).post(`${projectUrl}/milestones`).set(auth).send({ name: 'Consegna', date: '2027-04-01' }),
    ];
    for (const attempt of attempts) {
      const res = await attempt();
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('PROJECT_CLOSED');
    }

    // lettura consentita, poi riapertura
    expect((await request(app).get(`/api/v1/tasks/${task.id}`).set(auth)).body.data.allocated_hours).toBe(8);
    expect((await request(app).put(projectUrl).set(auth).send({ status: 'open' })).status).toBe(200);
    expect((await request(app).put(`/api/v1/tasks/${task.id}`).set(auth).send({ planned_hours: 10 })).status).toBe(200);
  });
});
