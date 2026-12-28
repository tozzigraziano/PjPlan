import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { computeLinkedDates as compute, dependentsClosure, findLinkCycle, type LinkEdge, type LinkTask } from '../src/lib/taskLinks';
import { migrateLegacyTaskLinks } from '../src/services/taskLinks';
import { buildApp, loginAs, prisma, resetDb } from './helpers';

const app = buildApp();

// I test di calcolo confrontano solo le date: i flag startAuto/dueAuto sono verificati a parte
const computeLinkedDates: typeof compute = (...args) => {
  const result = compute(...args);
  return { ...result, changes: result.changes.map((c) => ({ taskId: c.taskId, startDate: c.startDate, dueDate: c.dueDate })) as typeof result.changes };
};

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
    // il giorno prima del lunedì 15 è domenica: la scadenza arretra al venerdì 12
    expect(result.changes).toEqual([{ taskId: 1, startDate: '2027-03-01', dueDate: '2027-03-12' }]);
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
      { taskId: 2, startDate: '2027-03-22', dueDate: '2027-03-30' },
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

  it('derives the missing start from the due date and the planned hours (end link only), then chains further', () => {
    // 3 parte lunedì 22; 2 deve finire prima (ven 19), dura 3 giorni (24 h / 8 h) → parte mer 17; 1 (10 h presso cliente =
    // 1 giorno) deve finire prima dell'inizio di 2 → mar 16
    const tasks = [
      { ...task(1, null, null), plannedHours: 10, dailyHours: 10 },
      { ...task(2, null, null), plannedHours: 24, dailyHours: 8 },
      task(3, '2027-03-22', '2027-03-26'),
    ];
    const result = computeLinkedDates(tasks, [end(2, 3), end(1, 2)], all(tasks));
    expect(result.changes).toEqual([
      { taskId: 1, startDate: '2027-03-16', dueDate: '2027-03-16' },
      { taskId: 2, startDate: '2027-03-17', dueDate: '2027-03-19' },
    ]);
  });

  it('derives the due date from the planned hours and the daily hours of the execution type, skipping non working days', () => {
    const base = { ...task(2, null, null), plannedHours: 40 };
    const tasks = (dailyHours: number) => [task(1, null, '2027-03-04'), { ...base, dailyHours }];
    const due = (dailyHours: number, extra: Partial<LinkTask> = {}) => {
      const list = tasks(dailyHours);
      list[1] = { ...list[1], ...extra };
      return computeLinkedDates(list, [start(2, 1)], new Set([2])).changes[0];
    };
    // inizio ven 5; 40 h con 8 h/giorno = 5 giorni lavorativi → ven 5, 8, 9, 10, 11
    expect(due(8)).toEqual({ taskId: 2, startDate: '2027-03-05', dueDate: '2027-03-11' });
    // presso cliente (10 h/giorno): 4 giorni → ven 5, 8, 9, 10
    expect(due(10)).toEqual({ taskId: 2, startDate: '2027-03-05', dueDate: '2027-03-10' });
    // con il sabato lavorativo: ven 5, sab 6, 8, 9, 10
    expect(due(8, { saturdayWork: true })).toEqual({ taskId: 2, startDate: '2027-03-05', dueDate: '2027-03-10' });
    // festivo: venerdì 5 non lavorativo (salvo holiday_work) → inizio lun 8
    const holidays = { holidays: () => new Set(['2027-03-05']) };
    const list = tasks(8);
    expect(computeLinkedDates(list, [start(2, 1)], new Set([2]), holidays).changes[0]).toEqual({
      taskId: 2,
      startDate: '2027-03-08',
      dueDate: '2027-03-12',
    });
    list[1] = { ...list[1], holidayWork: true };
    expect(computeLinkedDates(list, [start(2, 1)], new Set([2]), holidays).changes[0].startDate).toBe('2027-03-05');
  });

  it('keeps a due date that is already consistent with the start', () => {
    const tasks = [task(1, null, '2027-03-04'), { ...task(2, null, '2027-03-30'), plannedHours: 8, dailyHours: 8 }];
    expect(computeLinkedDates(tasks, [start(2, 1)], all(tasks)).changes).toEqual([
      { taskId: 2, startDate: '2027-03-05', dueDate: '2027-03-30' },
    ]);
  });

  describe('calculated dates are recalculated, manual ones are kept', () => {
    // B: inizio collegato ad A (scade ven 5/3), ore pianificate 8 h su 8 h/giorno
    const a = task(1, null, '2027-03-05');
    const b = (extra: Partial<LinkTask>): LinkTask => ({ ...task(2, '2027-03-08', '2027-04-30'), plannedHours: 8, dailyHours: 8, ...extra });

    it('shrinks a due date written by the calculation when the hours go down, but keeps a manual one', () => {
      const auto = compute([a, b({ dueAuto: true, startAuto: true })], [start(2, 1)], new Set([2])).changes;
      expect(auto).toEqual([{ taskId: 2, startDate: '2027-03-08', dueDate: '2027-03-08', startAuto: true, dueAuto: true }]);
      expect(compute([a, b({})], [start(2, 1)], new Set([2])).changes).toEqual([]);
    });

    it('does not overwrite the dates just typed by the user, whatever the links say', () => {
      const tasks = [a, { ...b({ startDate: '2027-03-22', dueDate: '2027-03-26' }), pinStart: true, pinDue: true }, task(3, '2027-04-05', '2027-04-09')];
      const edges = [start(2, 1), end(2, 3)];
      expect(compute(tasks, edges, new Set([2])).changes).toEqual([]);
    });

    it('recalculates the due date from the successors when the task has both links', () => {
      const tasks = [a, b({ dueAuto: true, startAuto: true, dueDate: '2027-04-30' }), task(3, '2027-03-24', '2027-03-26')];
      expect(compute(tasks, [start(2, 1), end(2, 3)], new Set([2])).changes[0]).toMatchObject({ startDate: '2027-03-08', dueDate: '2027-03-23' });
    });
  });

  describe('linked tasks with only one date (feedback 55)', () => {
    // il task 2 ha solo la scadenza (ven 19/3) e fa da sorgente per il task 1, che deve finire prima del suo inizio
    const source = (extra: Partial<LinkTask> = {}): LinkTask => ({ ...task(2, null, '2027-03-19'), plannedHours: 24, dailyHours: 8, ...extra });
    const dependent = () => task(1, null, null);
    const run = (src: LinkTask, options = {}) =>
      computeLinkedDates([dependent(), src], [end(1, 2)], new Set([1]), options).changes;

    it('derives the missing start of the source from its due date and hours, without writing it', () => {
      // 24 h / 8 h = 3 giorni lavorativi → inizio mer 17 → il task 1 finisce mar 16
      expect(run(source())).toEqual([{ taskId: 1, startDate: '2027-03-16', dueDate: '2027-03-16' }]);
    });

    it('uses the remaining hours, the capacity of the assigned resources and the holidays of the plant', () => {
      // rimanenti 40 − 16 = 24 h con 12 h/giorno = 2 giorni: ven 19 e (gio 18 festivo) mer 17 → task 1 finisce mar 16
      const holidays = { holidays: () => new Set(['2027-03-18']) };
      const src = source({ plannedHours: 40, remainingHours: 24, assignedDailyHours: 12 });
      expect(run(src, holidays)).toEqual([{ taskId: 1, startDate: '2027-03-16', dueDate: '2027-03-16' }]);
      // senza festivo parte gio 18 → task 1 finisce mer 17
      expect(run(src)[0].dueDate).toBe('2027-03-17');
    });

    it('does not count the hours already covered by slots and starts no later than the first slot', () => {
      // 16 h su 24 sono negli slot (primo slot lun 8/3): restano 8 h = 1 giorno, ma l'inizio non è dopo il primo slot
      expect(run(source({ allocatedHours: 16, slotStart: '2027-03-08', slotEnd: '2027-03-12' }))[0].dueDate).toBe('2027-03-05');
    });

    it('derives the missing due date of a predecessor from its start date and remaining hours', () => {
      const tasks = [{ ...task(2, '2027-03-01', null), plannedHours: 24, dailyHours: 8 }, task(3, null, null)];
      // lun 1 + 3 giorni lavorativi → mer 3 → il successore parte gio 4
      expect(computeLinkedDates(tasks, [start(3, 2)], new Set([3])).changes).toEqual([
        { taskId: 3, startDate: '2027-03-04', dueDate: '2027-03-04' },
      ]);
    });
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
    // inizio dopo la scadenza più tarda (ven 12 → lun 15); scadenza dalle ore: 16 h / 8 h = 2 giorni lavorativi
    expect(await get(c.id)).toMatchObject({
      start_date: '2027-03-15',
      due_date: '2027-03-16',
      planned_hours: 16,
      start_linked_to_ids: [a.id, b.id],
    });
    // D eredita l'inizio dalla scadenza di C e mantiene la scadenza già coerente
    const d = await create({ name: 'D', start_date: '2027-03-01', due_date: '2027-03-20', start_linked_to_ids: [c.id] });
    expect(await get(d.id)).toMatchObject({ start_date: '2027-03-17', due_date: '2027-03-20' });

    // la scadenza di C sposta D, che resta valido (inizio <= scadenza)
    const putC = await request(app).put(`/api/v1/tasks/${c.id}`).set(auth).send({ due_date: '2027-03-18' });
    expect(putC.status).toBe(200);
    expect(await get(d.id)).toMatchObject({ start_date: '2027-03-19', due_date: '2027-03-20' });

    // spostando la scadenza di B (con A già prima) C resta dopo la scadenza più tarda tra i suoi predecessori
    await request(app).put(`/api/v1/tasks/${b.id}`).set(auth).send({ due_date: '2027-03-02' });
    expect(await get(c.id)).toMatchObject({ start_date: '2027-03-08', due_date: '2027-03-18' });
    expect((await get(d.id)).start_date).toBe('2027-03-19');
  });

  it('sets the due date from the earliest start of the successors (end links)', async () => {
    const { create, get } = await project();
    const s1 = await create({ name: 'S1', start_date: '2027-04-10', due_date: '2027-04-20' });
    const s2 = await create({ name: 'S2', start_date: '2027-04-06', due_date: '2027-04-20' });
    const t = await create({ name: 'T', start_date: '2027-04-01', end_linked_to_ids: [s1.id, s2.id] });
    expect(await get(t.id)).toMatchObject({ start_date: '2027-04-01', due_date: '2027-04-05', end_linked_to_ids: [s1.id, s2.id] });
  });

  it('fills the start date of an end-linked task from the planned hours and the daily hours setting', async () => {
    const { auth, create, get } = await project();
    const s = await create({ name: 'S', start_date: '2027-04-13', due_date: '2027-04-20' });
    // presso cliente 10 h/giorno (default): 30 h = 3 giorni, fine lun 12 → inizio gio 8
    const t = await create({ name: 'T', planned_hours: 30, location_type: 'cliente', end_linked_to_ids: [s.id] });
    expect(await get(t.id)).toMatchObject({ start_date: '2027-04-08', due_date: '2027-04-12' });

    // un task che dipende da T eredita le date a catena
    const u = await create({ name: 'U', planned_hours: 8, end_linked_to_ids: [t.id] });
    expect(await get(u.id)).toMatchObject({ start_date: '2027-04-07', due_date: '2027-04-07' });

    const settings = await request(app).put('/api/v1/settings/task_daily_hours').set(auth).send({ value: { sede: 8, remoto: 8, cliente: 6 } });
    expect(settings.status).toBe(200);
    // con 6 h/giorno 30 h = 5 giorni: ricalcolo esplicito dopo aver svuotato l'inizio
    await request(app).put(`/api/v1/tasks/${t.id}`).set(auth).send({ start_date: null });
    expect(await get(t.id)).toMatchObject({ start_date: '2027-04-06', due_date: '2027-04-12' });
  });

  it('propagates from a task with only the due date, using the remaining hours', async () => {
    const { create, get } = await project();
    // 40 h pianificate − 24 consuntivate = 16 h rimanenti = 2 giorni di 8 h: lun 19 e ven 16 → A parte ven 16
    const a = await create({ name: 'A', due_date: '2027-04-19', planned_hours: 40 });
    await prisma.task.update({ where: { id: a.id }, data: { loggedHours: 24 } });
    const b = await create({ name: 'B', end_linked_to_ids: [a.id] });
    expect(await get(b.id)).toMatchObject({ due_date: '2027-04-15' });
    // la data dedotta non viene scritta sul task sorgente
    expect(await get(a.id)).toMatchObject({ start_date: null, due_date: '2027-04-19' });
  });

  it('recalculates calculated dates when hours go down and lets the user set dates by hand', async () => {
    const { auth, create, get } = await project();
    const a = await create({ name: 'A', start_date: '2027-03-29', due_date: '2027-04-02' });
    const b = await create({ name: 'B', planned_hours: 80, start_linked_to_ids: [a.id] });
    // 80 h / 8 h = 10 giorni lavorativi da lun 5 aprile
    expect(await get(b.id)).toMatchObject({ start_date: '2027-04-05', due_date: '2027-04-16' });
    const put = (body: object) => request(app).put(`/api/v1/tasks/${b.id}`).set(auth).send(body);
    await put({ planned_hours: 8 });
    expect(await get(b.id)).toMatchObject({ start_date: '2027-04-05', due_date: '2027-04-05' });
    // modifica manuale (il modulo rinvia tutte le date): la scadenza indicata resta, anche salvando di nuovo
    await put({ start_date: '2027-04-05', due_date: '2027-05-14' });
    expect(await get(b.id)).toMatchObject({ start_date: '2027-04-05', due_date: '2027-05-14' });
    await put({ name: 'B2', start_date: '2027-04-05', due_date: '2027-05-14' });
    expect(await get(b.id)).toMatchObject({ start_date: '2027-04-05', due_date: '2027-05-14' });
    // anche l'inizio si può spostare a mano nonostante il collegamento
    await put({ start_date: '2027-04-12', due_date: '2027-05-14' });
    expect(await get(b.id)).toMatchObject({ start_date: '2027-04-12', due_date: '2027-05-14' });
  });

  it('reset: true rebuilds the manual dates of linked tasks from the links and the hours', async () => {
    const { auth, create, get } = await project();
    const a = await create({ name: 'A', start_date: '2027-03-29', due_date: '2027-04-02' });
    const b = await create({ name: 'B', planned_hours: 8, start_linked_to_ids: [a.id] });
    await request(app).put(`/api/v1/tasks/${b.id}`).set(auth).send({ start_date: '2027-04-05', due_date: '2027-05-14' });
    const calc = (body: object) => request(app).post('/api/v1/utils/calculate-dates').set(auth).send(body);
    await calc({ project_id: (await prisma.task.findUniqueOrThrow({ where: { id: b.id } })).projectId });
    expect(await get(b.id)).toMatchObject({ due_date: '2027-05-14' });
    const res = await calc({ project_id: (await prisma.task.findUniqueOrThrow({ where: { id: b.id } })).projectId, reset: true });
    expect(res.status).toBe(200);
    expect(await get(b.id)).toMatchObject({ start_date: '2027-04-05', due_date: '2027-04-05' });
    expect(await get(a.id)).toMatchObject({ start_date: '2027-03-29', due_date: '2027-04-02' });
  });

  it('exposes and validates the task_daily_hours setting', async () => {
    const { auth } = await project();
    const url = '/api/v1/settings/task_daily_hours';
    const initial = await request(app).get(url).set(auth);
    expect(initial.body.data).toMatchObject({ key: 'task_daily_hours', value: { sede: 8, remoto: 8, cliente: 10 }, is_default: true });
    expect((await request(app).put(url).set(auth).send({ value: { sede: 8, remoto: 8 } })).status).toBe(400);
    expect((await request(app).put(url).set(auth).send({ value: { sede: 8, remoto: 8, cliente: 25 } })).status).toBe(400);
    const saved = await request(app).put(url).set(auth).send({ value: { sede: 7.5, remoto: 6, cliente: 12 } });
    expect(saved.body.data).toMatchObject({ value: { sede: 7.5, remoto: 6, cliente: 12 }, is_default: false });
    const reset = await request(app).put(url).set(auth).send({ value: null });
    expect(reset.body.data.is_default).toBe(true);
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
      start_date: { from: '2027-03-01', to: '2027-03-08' },
      due_date: { from: '2027-03-03', to: '2027-03-08' },
    });
    expect(await get(c.id)).toMatchObject({ start_date: '2027-03-09', due_date: '2027-03-30' });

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
    expect((await get(b.id)).start_date).toBe('2027-03-08');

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
