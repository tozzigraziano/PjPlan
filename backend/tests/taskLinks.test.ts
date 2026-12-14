import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { computeLinkedDates, dependentsClosure, findLinkCycle, type LinkEdge, type LinkTask } from '../src/lib/taskLinks';
import { migrateLegacyTaskLinks } from '../src/services/taskLinks';
import { buildApp, loginAs, prisma, resetDb } from './helpers';

const app = buildApp();

const task = (id: number, startDate: string | null, dueDate: string | null, editable = true): LinkTask => ({
  id,
  startDate,
  dueDate,
  editable,
});
const start = (taskId: number, linkedTaskId: number): LinkEdge => ({ taskId, linkedTaskId, kind: 'start' });
const end = (taskId: number, linkedTaskId: number): LinkEdge => ({ taskId, linkedTaskId, kind: 'end' });
const all = (tasks: LinkTask[]) => new Set(tasks.map((t) => t.id));

describe('task links: pure date calculation', () => {
  it('starts a task the day after the LATEST due date of its predecessors, ignoring those without a due date', () => {
    const tasks = [task(1, null, '2027-03-05'), task(2, null, '2027-03-10'), task(3, null, null), task(4, null, '2027-03-31')];
    const result = computeLinkedDates(tasks, [start(4, 1), start(4, 2), start(4, 3)], all(tasks));
    expect(result.changes).toEqual([{ taskId: 4, startDate: '2027-03-11', dueDate: '2027-03-31' }]);
  });

  it('ends a task the day before the EARLIEST start date of its successors', () => {
    const tasks = [task(1, '2027-03-01', null), task(2, '2027-03-20', '2027-03-25'), task(3, '2027-03-15', '2027-03-18')];
    const result = computeLinkedDates(tasks, [end(1, 2), end(1, 3)], all(tasks));
    expect(result.changes).toEqual([{ taskId: 1, startDate: '2027-03-01', dueDate: '2027-03-14' }]);
  });

  it('propagates along chains in topological order, regardless of ids', () => {
    // 3 → 2 → 1 (3 va prima): 2 inizia dopo 3, 1 dopo 2
    const tasks = [task(1, '2027-03-01', '2027-03-02'), task(2, '2027-03-01', '2027-03-04'), task(3, '2027-03-01', '2027-03-08')];
    const result = computeLinkedDates(tasks, [start(1, 2), start(2, 3)], all(tasks));
    expect(result.changes).toEqual([
      { taskId: 1, startDate: '2027-03-10', dueDate: '2027-03-10' },
      { taskId: 2, startDate: '2027-03-09', dueDate: '2027-03-09' },
    ]);
  });

  it('moves the due date along only when the new start would pass it, and flags incompatible constraints', () => {
    const tasks = [task(1, null, '2027-03-20'), task(2, '2027-03-01', '2027-03-30')];
    expect(computeLinkedDates(tasks, [start(2, 1)], all(tasks)).changes).toEqual([
      { taskId: 2, startDate: '2027-03-21', dueDate: '2027-03-30' },
    ]);

    // inizio vincolato al 2027-03-21 e fine vincolata al 2027-03-10 dal successore: conflitto, task invariato
    const clash = [task(1, null, '2027-03-20'), task(2, '2027-03-01', '2027-03-30'), task(3, '2027-03-11', '2027-03-12')];
    const result = computeLinkedDates(clash, [start(2, 1), end(2, 3)], all(clash));
    expect(result.conflicts).toEqual([2]);
    expect(result.changes).toEqual([]);
  });

  it('never recalculates completed/cancelled tasks nor tasks out of scope', () => {
    const tasks = [task(1, null, '2027-03-05'), task(2, '2027-03-01', '2027-03-02', false), task(3, '2027-03-01', '2027-03-02')];
    const links = [start(2, 1), start(3, 1)];
    expect(computeLinkedDates(tasks, links, all(tasks)).changes.map((c) => c.taskId)).toEqual([3]);
    expect(computeLinkedDates(tasks, links, new Set([2])).changes).toEqual([]);
  });

  it('detects precedence cycles and computes the dependents closure', () => {
    expect(findLinkCycle([start(2, 1), start(3, 2)])).toBeNull();
    expect(findLinkCycle([start(2, 1), start(1, 2)])).not.toBeNull();
    expect(findLinkCycle([start(2, 1), end(2, 1)])).not.toBeNull();
    // A fine-collegato a B e B inizio-collegato ad A descrivono la stessa precedenza: nessun ciclo
    expect(findLinkCycle([end(1, 2), start(2, 1)])).toBeNull();
    expect(findLinkCycle([start(1, 1)])).not.toBeNull();
    expect([...dependentsClosure([start(2, 1), start(3, 2), end(4, 1)], [1])].sort()).toEqual([1, 2, 3, 4]);
  });

  it('terminates on mutually consistent end/start links', () => {
    const tasks = [task(1, '2027-03-01', '2027-03-04'), task(2, '2027-03-05', '2027-03-09')];
    expect(computeLinkedDates(tasks, [end(1, 2), start(2, 1)], all(tasks)).changes).toEqual([]);
  });
});

describe('task links: API', () => {
  beforeEach(resetDb);
  afterAll(() => prisma.$disconnect());

  async function project() {
    const { auth } = await loginAs(app, 'admin');
    const p = await prisma.project.create({ data: { name: 'Impianto' } });
    const url = `/api/v1/projects/${p.id}/tasks`;
    const create = async (body: object) => {
      const res = await request(app).post(url).set(auth).send({ name: 'T', ...body });
      if (res.status !== 201) throw new Error(JSON.stringify(res.body));
      return res.body.data as { id: number; start_date: string | null; due_date: string | null };
    };
    const get = async (id: number) => (await request(app).get(`/api/v1/tasks/${id}`).set(auth)).body.data;
    return { auth, p, url, create, get };
  }

  it('recalculates start/due from several linked tasks and propagates to dependents', async () => {
    const { auth, create, get } = await project();
    const a = await create({ name: 'A', start_date: '2027-03-01', due_date: '2027-03-05', planned_hours: 10 });
    const b = await create({ name: 'B', start_date: '2027-03-01', due_date: '2027-03-12' });
    const c = await create({ name: 'C', planned_hours: 16, start_linked_to_ids: [a.id, b.id] });
    expect(await get(c.id)).toMatchObject({
      start_date: '2027-03-13',
      due_date: null,
      planned_hours: 16,
      start_linked_to_ids: [a.id, b.id],
    });
    const d = await create({ name: 'D', start_date: '2027-03-01', due_date: '2027-03-20', start_linked_to_ids: [c.id] });
    // C non ha ancora scadenza: D ignora C
    expect((await get(d.id)).start_date).toBe('2027-03-01');

    // la scadenza di C sposta D, che resta valido (inizio <= scadenza)
    const putC = await request(app).put(`/api/v1/tasks/${c.id}`).set(auth).send({ due_date: '2027-03-18' });
    expect(putC.status).toBe(200);
    expect(await get(d.id)).toMatchObject({ start_date: '2027-03-19', due_date: '2027-03-20' });

    // spostando la scadenza di B (con A già prima) C resta dopo la scadenza più tarda tra i suoi predecessori
    await request(app).put(`/api/v1/tasks/${b.id}`).set(auth).send({ due_date: '2027-03-02' });
    expect(await get(c.id)).toMatchObject({ start_date: '2027-03-06', due_date: '2027-03-18' });
    expect((await get(d.id)).start_date).toBe('2027-03-19');
  });

  it('sets the due date from the earliest start of the successors (end links)', async () => {
    const { create, get } = await project();
    const s1 = await create({ name: 'S1', start_date: '2027-04-10', due_date: '2027-04-20' });
    const s2 = await create({ name: 'S2', start_date: '2027-04-06', due_date: '2027-04-20' });
    const t = await create({ name: 'T', start_date: '2027-04-01', end_linked_to_ids: [s1.id, s2.id] });
    expect(await get(t.id)).toMatchObject({ start_date: '2027-04-01', due_date: '2027-04-05', end_linked_to_ids: [s1.id, s2.id] });
  });

  it('rejects links to other projects, to itself and dependency cycles; keeps links on partial updates', async () => {
    const { auth, p, create, get } = await project();
    const other = await prisma.project.create({ data: { name: 'Altro' } });
    const foreign = await prisma.task.create({ data: { projectId: other.id, name: 'X' } });
    const a = await create({ name: 'A' });
    const b = await create({ name: 'B', start_linked_to_ids: [a.id] });
    const put = (id: number, body: object) => request(app).put(`/api/v1/tasks/${id}`).set(auth).send(body);

    expect((await put(a.id, { start_linked_to_ids: [foreign.id] })).body.error.code).toBe('INVALID_TASK_LINK');
    expect((await put(a.id, { end_linked_to_ids: [a.id] })).body.error.code).toBe('INVALID_TASK_LINK');
    expect((await put(a.id, { start_linked_to_ids: [999999] })).body.error.code).toBe('INVALID_TASK_LINK');
    const cycle = await put(a.id, { start_linked_to_ids: [b.id] });
    expect(cycle.status).toBe(422);
    expect(cycle.body.error.code).toBe('TASK_LINK_CYCLE');
    // "A termina prima di B" è la stessa precedenza di "B inizia dopo A": nessun ciclo
    expect((await put(a.id, { end_linked_to_ids: [b.id] })).status).toBe(200);
    expect((await put(b.id, { name: 'B2' })).status).toBe(200);
    expect((await get(b.id)).start_linked_to_ids).toEqual([a.id]);

    // svuotare i collegamenti li rimuove, e i task eliminati spariscono dai collegamenti
    expect((await put(b.id, { start_linked_to_ids: [] })).body.data.start_linked_to_ids).toEqual([]);
    expect(await prisma.taskLink.count({ where: { task: { projectId: p.id } } })).toBe(1);
    await request(app).delete(`/api/v1/tasks/${b.id}`).set(auth);
    expect(await prisma.taskLink.count()).toBe(0);
  });

  it('POST /utils/calculate-dates recalculates a task with its dependents or the whole project', async () => {
    const { auth, p, create, get } = await project();
    const a = await create({ name: 'A', start_date: '2027-03-01', due_date: '2027-03-05' });
    const b = await create({ name: 'B', start_date: '2027-03-01', due_date: '2027-03-03' });
    const c = await create({ name: 'C', start_date: '2027-03-01', due_date: '2027-03-30' });
    // collegamenti scritti senza ricalcolo (simula date non allineate)
    await prisma.taskLink.createMany({
      data: [
        { taskId: b.id, linkedTaskId: a.id, kind: 'start' },
        { taskId: c.id, linkedTaskId: b.id, kind: 'start' },
      ],
    });
    const calc = (body: object) => request(app).post('/api/v1/utils/calculate-dates').set(auth).send(body);

    const single = await calc({ task_id: b.id });
    expect(single.status).toBe(200);
    expect(single.body.data).toMatchObject({ project_id: p.id, skipped: false, conflicts: [] });
    expect(single.body.data.changed.map((c: { task_id: number }) => c.task_id)).toEqual([b.id, c.id]);
    expect(single.body.data.changed[0]).toMatchObject({
      task_name: 'B',
      start_date: { from: '2027-03-01', to: '2027-03-06' },
      due_date: { from: '2027-03-03', to: '2027-03-06' },
    });
    expect(await get(c.id)).toMatchObject({ start_date: '2027-03-07', due_date: '2027-03-30' });

    expect((await calc({ project_id: p.id })).body.data.changed).toEqual([]);
    expect((await calc({})).status).toBe(400);
    expect((await calc({ project_id: p.id, task_id: a.id })).status).toBe(400);
    expect((await calc({ project_id: 999999 })).status).toBe(404);
    expect((await request(app).post('/api/v1/utils/calculate-dates').send({ project_id: p.id })).status).toBe(401);
    const { auth: resourceAuth } = await loginAs(app, 'resource');
    expect((await request(app).post('/api/v1/utils/calculate-dates').set(resourceAuth).send({ project_id: p.id })).status).toBe(403);
  });

  it('never touches the dates of a closed project', async () => {
    const { auth, p, create } = await project();
    const a = await create({ name: 'A', due_date: '2027-03-05' });
    const b = await create({ name: 'B', start_date: '2027-03-01' });
    await prisma.taskLink.create({ data: { taskId: b.id, linkedTaskId: a.id, kind: 'start' } });
    await prisma.project.update({ where: { id: p.id }, data: { status: 'closed' } });
    const res = await request(app).post('/api/v1/utils/calculate-dates').set(auth).send({ project_id: p.id });
    expect(res.body.data).toEqual({ project_id: p.id, skipped: true, reason: 'PROJECT_CLOSED', changed: [], conflicts: [] });
    expect((await prisma.task.findUniqueOrThrow({ where: { id: b.id } })).startDate?.toISOString().slice(0, 10)).toBe('2027-03-01');
  });

  it('copies the links with a task and exports/imports them', async () => {
    const { auth, create, get } = await project();
    const a = await create({ name: 'A', due_date: '2027-03-05' });
    const s = await create({ name: 'S', start_date: '2027-03-20' });
    const b = await create({ name: 'B', start_linked_to_ids: [a.id], end_linked_to_ids: [s.id] });
    const copy = await request(app).post(`/api/v1/tasks/${b.id}/copy`).set(auth).send({});
    expect(copy.body.data).toMatchObject({ start_linked_to_ids: [a.id], end_linked_to_ids: [s.id] });
    expect((await get(b.id)).start_date).toBe('2027-03-06');

    const dump = (await request(app).get('/api/v1/export').set(auth)).body.data;
    const exported = dump.projects[0].tasks.find((t: { id: number }) => t.id === b.id);
    expect(exported).toMatchObject({ start_linked_to_ids: [a.id], end_linked_to_ids: [s.id] });
    expect(exported).not.toHaveProperty('start_linked_to');

    const imported = await request(app).post('/api/v1/import').set(auth).send(dump);
    expect(imported.status).toBe(201);
    const links = await prisma.taskLink.findMany({ where: { task: { projectId: { not: dump.projects[0].id } } } });
    expect(links.map((l) => l.kind).sort()).toEqual(['end', 'end', 'start', 'start']);
  });

  it('migrates the legacy single columns into task_links idempotently', async () => {
    const { p } = await project();
    const a = await prisma.task.create({ data: { projectId: p.id, name: 'A' } });
    const b = await prisma.task.create({ data: { projectId: p.id, name: 'B', startLinkedTo: a.id, endLinkedTo: a.id } });
    expect(await migrateLegacyTaskLinks(prisma)).toBe(2);
    expect(
      await prisma.taskLink.findMany({ where: { taskId: b.id }, select: { kind: true, linkedTaskId: true }, orderBy: { kind: 'asc' } }),
    ).toEqual([
      { kind: 'start', linkedTaskId: a.id },
      { kind: 'end', linkedTaskId: a.id },
    ]);
    expect(await prisma.task.findUniqueOrThrow({ where: { id: b.id } })).toMatchObject({ startLinkedTo: null, endLinkedTo: null });
    expect(await migrateLegacyTaskLinks(prisma)).toBe(0);
    expect(await prisma.taskLink.count()).toBe(2);
  });
});
