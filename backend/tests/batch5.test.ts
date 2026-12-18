import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { rollupFolders, subtreeIds, wouldCreateCycle, folderPath, type HoursSum } from '../src/lib/folders';
import { placeBefore } from '../src/lib/ordering';
import { deriveProjectStatus, migrateRevisionStatuses } from '../src/services/revisions';
import { buildApp, createResource, createResourceType, loginAs, prisma, resetDb } from './helpers';

const app = buildApp();

beforeEach(resetDb);
afterAll(() => prisma.$disconnect());

type Auth = { Authorization: string };
const api = (path: string) => `/api/v1${path}`;

async function project(auth: Auth, body: Record<string, unknown> = {}) {
  const res = await request(app).post(api('/projects')).set(auth).send({ name: 'P', ...body });
  expect(res.status).toBe(201);
  return res.body.data as { id: number };
}

async function revision(auth: Auth, projectId: number, code: string, status?: 'open' | 'closed') {
  const res = await request(app).post(api(`/projects/${projectId}/revisions`)).set(auth).send({ code, status });
  expect(res.status).toBe(201);
  return res.body.data as { id: number; status: string };
}

const sum = (planned: number, allocated = 0, logged = 0, remaining = planned - logged): HoursSum => ({
  plannedHours: planned,
  allocatedHours: allocated,
  loggedHours: logged,
  remainingHours: remaining,
  taskCount: 1,
});

describe('folder rollup (pure logic)', () => {
  const folders = [
    { id: 1, parentId: null, name: 'Assemblaggio' },
    { id: 2, parentId: 1, name: 'Gruppo' },
    { id: 3, parentId: 2, name: 'Carpenteria' },
    { id: 4, parentId: null, name: 'Altro' },
  ];

  it('sums descendants once and leaves unrelated folders alone', () => {
    const totals = rollupFolders(
      folders,
      new Map([
        [1, sum(10, 4, 2)],
        [3, sum(30, 30, 12)],
        [4, sum(5)],
      ]),
    );
    expect(totals.get(3)).toMatchObject({ planned_hours: 30, allocated_hours: 30, logged_hours: 12, task_count: 1 });
    expect(totals.get(2)).toMatchObject({ planned_hours: 30, task_count: 1 });
    expect(totals.get(1)).toMatchObject({
      planned_hours: 40,
      allocated_hours: 34,
      unallocated_hours: 6,
      logged_hours: 14,
      remaining_hours: 26,
      completion_pct: 35,
      task_count: 2,
    });
    expect(totals.get(4)?.planned_hours).toBe(5);
  });

  it('detects cycles, collects subtrees and builds paths', () => {
    expect([...subtreeIds(folders, 1)].sort()).toEqual([1, 2, 3]);
    expect(wouldCreateCycle(folders, 1, 3)).toBe(true);
    expect(wouldCreateCycle(folders, 1, 1)).toBe(true);
    expect(wouldCreateCycle(folders, 3, 4)).toBe(false);
    expect(wouldCreateCycle(folders, 3, null)).toBe(false);
    expect(folderPath(folders, 3)).toEqual(['Assemblaggio', 'Gruppo', 'Carpenteria']);
  });
});

describe('revision status drives the project status (feedback 33)', () => {
  it('derives the status from the revisions', () => {
    expect(deriveProjectStatus([], 'closed')).toBe('closed');
    expect(deriveProjectStatus(['closed', 'open'], 'closed')).toBe('open');
    expect(deriveProjectStatus(['closed', 'closed'], 'open')).toBe('closed');
  });

  it('closes the project when all revisions are closed and reopens it with one open revision', async () => {
    const { auth } = await loginAs(app, 'admin');
    const { id } = await project(auth);
    const a = await revision(auth, id, 'A');
    const b = await revision(auth, id, 'B');
    expect(a.status).toBe('open');
    const status = async () => (await request(app).get(api(`/projects/${id}`)).set(auth)).body.data.status;
    expect(await status()).toBe('open');

    await request(app).put(api(`/projects/${id}/revisions/${a.id}`)).set(auth).send({ status: 'closed' });
    expect(await status()).toBe('open');
    const closed = await request(app).put(api(`/projects/${id}/revisions/${b.id}`)).set(auth).send({ status: 'closed' });
    expect(closed.body.data.status).toBe('closed');
    expect(await status()).toBe('closed');

    // progetto chiuso: scritture bloccate, ma una revisione si può riaprire
    const blocked = await request(app).post(api(`/projects/${id}/tasks`)).set(auth).send({ name: 'T' });
    expect(blocked.status).toBe(409);
    expect(blocked.body.error.code).toBe('PROJECT_CLOSED');
    const renamed = await request(app).put(api(`/projects/${id}/revisions/${a.id}`)).set(auth).send({ code: 'A2' });
    expect(renamed.status).toBe(409);
    expect(
      (await request(app).post(api(`/projects/${id}/revisions`)).set(auth).send({ code: 'C' })).status,
    ).toBe(409);
    const reopened = await request(app).put(api(`/projects/${id}/revisions/${a.id}`)).set(auth).send({ status: 'open' });
    expect(reopened.status).toBe(200);
    expect(await status()).toBe('open');
    expect((await request(app).post(api(`/projects/${id}/tasks`)).set(auth).send({ name: 'T' })).status).toBe(201);
  });

  it('refuses to set the project status by hand when it has revisions, but keeps it manual without', async () => {
    const { auth } = await loginAs(app, 'admin');
    const manual = await project(auth);
    const closed = await request(app).put(api(`/projects/${manual.id}`)).set(auth).send({ status: 'closed' });
    expect(closed.body.data.status).toBe('closed');
    expect((await request(app).put(api(`/projects/${manual.id}`)).set(auth).send({ status: 'open' })).body.data.status).toBe('open');

    const { id } = await project(auth);
    await revision(auth, id, 'A');
    const res = await request(app).put(api(`/projects/${id}`)).set(auth).send({ status: 'closed' });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('STATUS_FROM_REVISIONS');
    // lo stesso valore (o nessuno stato) non è un cambio
    expect((await request(app).put(api(`/projects/${id}`)).set(auth).send({ status: 'open', name: 'Nuovo' })).status).toBe(200);
  });

  it('closing the last open revision by deleting is consistent, and a closed revision created closes the project', async () => {
    const { auth } = await loginAs(app, 'admin');
    const { id } = await project(auth);
    const only = await revision(auth, id, 'A', 'closed');
    expect((await request(app).get(api(`/projects/${id}`)).set(auth)).body.data.status).toBe('closed');
    await prisma.project.update({ where: { id }, data: { status: 'open' } });
    await request(app).put(api(`/projects/${id}/revisions/${only.id}`)).set(auth).send({ status: 'open' });
    expect((await request(app).get(api(`/projects/${id}`)).set(auth)).body.data.status).toBe('open');
  });

  it('migrates closed projects with open revisions (idempotent)', async () => {
    const closed = await prisma.project.create({ data: { name: 'Old', status: 'closed' } });
    await prisma.projectRevision.createMany({ data: [{ projectId: closed.id, code: 'A' }, { projectId: closed.id, code: 'B' }] });
    const openProject = await prisma.project.create({ data: { name: 'Open' } });
    await prisma.projectRevision.create({ data: { projectId: openProject.id, code: 'A' } });
    expect(await migrateRevisionStatuses(prisma)).toBe(2);
    expect(await migrateRevisionStatuses(prisma)).toBe(0);
    expect((await prisma.projectRevision.findMany({ where: { projectId: closed.id } })).map((r) => r.status)).toEqual(['closed', 'closed']);
    expect((await prisma.project.findUniqueOrThrow({ where: { id: closed.id } })).status).toBe('closed');
    expect((await prisma.project.findUniqueOrThrow({ where: { id: openProject.id } })).status).toBe('open');
  });
});

describe('task folders (feedback 48)', () => {
  async function folder(auth: Auth, projectId: number, body: Record<string, unknown>) {
    const res = await request(app).post(api(`/projects/${projectId}/folders`)).set(auth).send(body);
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    return res.body.data as { id: number; parent_id: number | null; revision_id: number | null; planned_hours: number };
  }

  it('nests folders, rolls up hours without double counting and keeps project totals', async () => {
    const { auth } = await loginAs(app, 'admin');
    const { id } = await project(auth);
    const rev = await revision(auth, id, 'A');
    const top = await folder(auth, id, { name: 'Assemblaggio', revision_id: rev.id });
    const group = await folder(auth, id, { name: 'Gruppo', parent_id: top.id });
    const carp = await folder(auth, id, { name: 'Carpenteria', parent_id: group.id });
    expect(carp.revision_id).toBe(rev.id);

    const type = await createResourceType();
    const resource = await createResource(type.id);
    const make = async (name: string, folderId: number | null, planned: number, logged = 0) => {
      const res = await request(app).post(api(`/projects/${id}/tasks`)).set(auth).send({ name, folder_id: folderId, planned_hours: planned });
      expect(res.status, JSON.stringify(res.body)).toBe(201);
      if (logged > 0) await prisma.task.update({ where: { id: res.body.data.id }, data: { loggedHours: logged, remainingHours: Math.max(0, planned - logged) } });
      return res.body.data as { id: number; revision_id: number | null; folder_id: number | null };
    };
    const t1 = await make('Saldatura', carp.id, 20, 5);
    const t2 = await make('Taglio', group.id, 10);
    await make('Fuori', null, 7);
    expect(t1.revision_id).toBe(rev.id);
    await prisma.allocationSlot.create({
      data: { taskId: t1.id, resourceId: resource.id, startDate: new Date('2027-03-01'), endDate: new Date('2027-03-02'), allocatedHours: 12 },
    });
    expect(t2.folder_id).toBe(group.id);

    const list = (await request(app).get(api(`/projects/${id}/folders`)).set(auth)).body.data as Array<Record<string, number>>;
    const byId = new Map(list.map((f) => [f.id, f]));
    expect(byId.get(carp.id)).toMatchObject({ planned_hours: 20, allocated_hours: 12, logged_hours: 5, task_count: 1 });
    expect(byId.get(group.id)).toMatchObject({ planned_hours: 30, allocated_hours: 12, logged_hours: 5, task_count: 2 });
    expect(byId.get(top.id)).toMatchObject({ planned_hours: 30, allocated_hours: 12, logged_hours: 5, task_count: 2 });

    // le cartelle non aggiungono ore: il progetto somma solo i task
    expect((await request(app).get(api(`/projects/${id}`)).set(auth)).body.data.planned_hours).toBe(37);
  });

  it('validates parent, revision and cycles; moving a folder moves its tasks to the new revision', async () => {
    const { auth } = await loginAs(app, 'admin');
    const { id } = await project(auth);
    const other = await project(auth);
    const r1 = await revision(auth, id, 'A');
    const r2 = await revision(auth, id, 'B');
    const parent = await folder(auth, id, { name: 'Padre', revision_id: r1.id });
    const child = await folder(auth, id, { name: 'Figlio', parent_id: parent.id });
    const foreign = await folder(auth, other.id, { name: 'Altro progetto' });

    const bad = (body: Record<string, unknown>) => request(app).post(api(`/projects/${id}/folders`)).set(auth).send({ name: 'X', ...body });
    expect((await bad({ parent_id: foreign.id })).status).toBe(422);
    expect((await bad({ parent_id: parent.id, revision_id: r2.id })).status).toBe(422);
    const cycle = await request(app).put(api(`/folders/${parent.id}`)).set(auth).send({ parent_id: child.id });
    expect(cycle.status).toBe(422);
    expect(cycle.body.error.code).toBe('FOLDER_CYCLE');

    // task in cartella con revisione diversa
    const mismatch = await request(app).post(api(`/projects/${id}/tasks`)).set(auth).send({ name: 'T', folder_id: parent.id, revision_id: r2.id });
    expect(mismatch.status).toBe(422);
    const task = await request(app).post(api(`/projects/${id}/tasks`)).set(auth).send({ name: 'T', folder_id: child.id });
    expect(task.body.data.revision_id).toBe(r1.id);

    // spostare la cartella radice in un'altra revisione porta sottocartelle e task
    const moved = await request(app).put(api(`/folders/${parent.id}`)).set(auth).send({ revision_id: r2.id });
    expect(moved.status).toBe(200);
    expect((await prisma.taskFolder.findUniqueOrThrow({ where: { id: child.id } })).revisionId).toBe(r2.id);
    expect((await prisma.task.findUniqueOrThrow({ where: { id: task.body.data.id } })).revisionId).toBe(r2.id);

    // cambiare solo la revisione del task lo porta fuori dalla cartella
    const out = await request(app).put(api(`/tasks/${task.body.data.id}`)).set(auth).send({ revision_id: r1.id });
    expect(out.status).toBe(200);
    expect(out.body.data).toMatchObject({ revision_id: r1.id, folder_id: null });
  });

  it('deleting a folder keeps tasks and subfolders, moving them up one level', async () => {
    const { auth } = await loginAs(app, 'admin');
    const { id } = await project(auth);
    const top = await folder(auth, id, { name: 'Top' });
    const mid = await folder(auth, id, { name: 'Mid', parent_id: top.id });
    const leaf = await folder(auth, id, { name: 'Leaf', parent_id: mid.id });
    const task = await request(app).post(api(`/projects/${id}/tasks`)).set(auth).send({ name: 'T', folder_id: mid.id });
    expect((await request(app).delete(api(`/folders/${mid.id}`)).set(auth)).status).toBe(200);
    expect((await prisma.taskFolder.findUniqueOrThrow({ where: { id: leaf.id } })).parentId).toBe(top.id);
    expect((await prisma.task.findUniqueOrThrow({ where: { id: task.body.data.id } })).folderId).toBe(top.id);
  });

  it('limits the nesting depth and blocks writes on closed projects', async () => {
    const { auth } = await loginAs(app, 'admin');
    const { id } = await project(auth);
    let parent: number | null = null;
    for (let level = 1; level <= 10; level += 1) parent = (await folder(auth, id, { name: `L${level}`, parent_id: parent })).id;
    const tooDeep = await request(app).post(api(`/projects/${id}/folders`)).set(auth).send({ name: 'L11', parent_id: parent });
    expect(tooDeep.status).toBe(409);
    expect(tooDeep.body.error.code).toBe('FOLDER_TOO_DEEP');

    await request(app).put(api(`/projects/${id}`)).set(auth).send({ status: 'closed' });
    const closed = await request(app).post(api(`/projects/${id}/folders`)).set(auth).send({ name: 'Z' });
    expect(closed.status).toBe(409);
    expect(closed.body.error.code).toBe('PROJECT_CLOSED');
  });

  it('keeps folders (and revision status) when copying a project and through export/import', async () => {
    const { auth } = await loginAs(app, 'admin');
    const { id } = await project(auth, { code: 'F-1' });
    const rev = await revision(auth, id, 'A');
    const top = await folder(auth, id, { name: 'Top', revision_id: rev.id });
    const sub = await folder(auth, id, { name: 'Sub', parent_id: top.id });
    await request(app).post(api(`/projects/${id}/tasks`)).set(auth).send({ name: 'T', folder_id: sub.id, planned_hours: 4 });

    const copied = await request(app).post(api(`/projects/${id}/copy`)).set(auth).send({ name: 'Copia', code: 'F-2' });
    expect(copied.status).toBe(201);
    const copiedFolders = await prisma.taskFolder.findMany({ where: { projectId: copied.body.data.id }, orderBy: { id: 'asc' } });
    expect(copiedFolders.map((f) => [f.name, f.parentId === null ? null : copiedFolders.find((g) => g.id === f.parentId)?.name])).toEqual([
      ['Top', null],
      ['Sub', 'Top'],
    ]);
    const copiedTask = await prisma.task.findFirstOrThrow({ where: { projectId: copied.body.data.id } });
    expect(copiedTask.folderId).toBe(copiedFolders[1].id);

    await request(app).put(api(`/projects/${id}/revisions/${rev.id}`)).set(auth).send({ status: 'closed' });
    const dump = await request(app).get(api('/export')).set(auth);
    expect(dump.status).toBe(200);
    const exported = (dump.body.data as { projects: Array<{ code: string; status: string; folders: unknown[]; revisions: Array<{ status: string }> }> }).projects.find((p) => p.code === 'F-1')!;
    expect(exported.folders).toHaveLength(2);
    expect(exported.revisions[0].status).toBe('closed');
    expect(exported.status).toBe('closed');

    exported.code = 'F-3';
    const imported = await request(app).post(api('/import')).set(auth).send({ ...dump.body.data, projects: [exported] });
    expect(imported.status, JSON.stringify(imported.body)).toBe(201);
    const importedProject = await prisma.project.findFirstOrThrow({ where: { code: 'F-3' } });
    expect(importedProject.status).toBe('closed');
    expect(await prisma.taskFolder.count({ where: { projectId: importedProject.id } })).toBe(2);
    const importedTask = await prisma.task.findFirstOrThrow({ where: { projectId: importedProject.id } });
    expect(importedTask.folderId).not.toBeNull();
  });
});

describe('copy a task into another project/revision/folder (paste, feedback 39)', () => {
  it('keeps the old behaviour without a destination (same project, revision, folder, links)', async () => {
    const { auth } = await loginAs(app, 'admin');
    const { id } = await project(auth);
    const rev = await revision(auth, id, 'A');
    const f = await request(app).post(api(`/projects/${id}/folders`)).set(auth).send({ name: 'F', revision_id: rev.id });
    const a = await request(app).post(api(`/projects/${id}/tasks`)).set(auth).send({ name: 'A', folder_id: f.body.data.id, planned_hours: 6 });
    const b = await request(app).post(api(`/projects/${id}/tasks`)).set(auth).send({ name: 'B', start_linked_to_ids: [a.body.data.id] });
    const copy = await request(app).post(api(`/tasks/${b.body.data.id}/copy`)).set(auth).send({});
    expect(copy.status).toBe(201);
    expect(copy.body.data.start_linked_to_ids).toEqual([a.body.data.id]);
    const copyA = await request(app).post(api(`/tasks/${a.body.data.id}/copy`)).set(auth).send({ name: 'A (copia)' });
    expect(copyA.body.data).toMatchObject({ name: 'A (copia)', project_id: id, revision_id: rev.id, folder_id: f.body.data.id, logged_hours: 0, planned_hours: 6 });
  });

  it('pastes into another project dropping project-bound references', async () => {
    const { auth } = await loginAs(app, 'admin');
    const clientA = await prisma.client.create({ data: { name: 'A' } });
    const clientB = await prisma.client.create({ data: { name: 'B' } });
    const address = await prisma.clientAddress.create({ data: { clientId: clientA.id, address: 'Via 1' } });
    const source = await project(auth, { client_id: clientA.id });
    const target = await project(auth, { client_id: clientB.id });
    const sameClient = await project(auth, { client_id: clientA.id });
    const milestone = await request(app).post(api(`/projects/${source.id}/milestones`)).set(auth).send({ name: 'M', date: '2027-03-10' });
    const a = await request(app)
      .post(api(`/projects/${source.id}/tasks`))
      .set(auth)
      .send({ name: 'A', planned_hours: 8, location_type: 'cliente', address_id: address.id, linked_milestone_id: milestone.body.data.id });
    const b = await request(app).post(api(`/projects/${source.id}/tasks`)).set(auth).send({ name: 'B', end_linked_to_ids: [a.body.data.id] });
    expect(b.status).toBe(201);
    const rev = await revision(auth, target.id, 'R1');
    const f = await request(app).post(api(`/projects/${target.id}/folders`)).set(auth).send({ name: 'F', revision_id: rev.id });

    const pasted = await request(app)
      .post(api(`/tasks/${a.body.data.id}/copy`))
      .set(auth)
      .send({ project_id: target.id, folder_id: f.body.data.id });
    expect(pasted.status, JSON.stringify(pasted.body)).toBe(201);
    expect(pasted.body.data).toMatchObject({
      project_id: target.id,
      revision_id: rev.id,
      folder_id: f.body.data.id,
      address_id: null,
      linked_milestone_id: null,
      planned_hours: 8,
      status: 'open',
      location_type: 'cliente',
    });
    const withLinks = await request(app).post(api(`/tasks/${b.body.data.id}/copy`)).set(auth).send({ project_id: target.id });
    expect(withLinks.body.data).toMatchObject({ revision_id: null, folder_id: null, start_linked_to_ids: [], end_linked_to_ids: [] });

    // stesso cliente: l'indirizzo resta
    const keep = await request(app).post(api(`/tasks/${a.body.data.id}/copy`)).set(auth).send({ project_id: sameClient.id });
    expect(keep.body.data.address_id).toBe(address.id);

    // destinazioni non valide
    const wrongRevision = await request(app).post(api(`/tasks/${a.body.data.id}/copy`)).set(auth).send({ project_id: sameClient.id, revision_id: rev.id });
    expect(wrongRevision.status).toBe(422);
    expect((await request(app).post(api(`/tasks/${a.body.data.id}/copy`)).set(auth).send({ project_id: 99999 })).status).toBe(404);
  });

  it('refuses a closed destination but can copy out of a closed project', async () => {
    const { auth } = await loginAs(app, 'admin');
    const source = await project(auth);
    const target = await project(auth);
    const task = await request(app).post(api(`/projects/${source.id}/tasks`)).set(auth).send({ name: 'A' });
    await prisma.project.update({ where: { id: target.id }, data: { status: 'closed' } });
    const closed = await request(app).post(api(`/tasks/${task.body.data.id}/copy`)).set(auth).send({ project_id: target.id });
    expect(closed.status).toBe(409);
    expect(closed.body.error.code).toBe('PROJECT_CLOSED');
    await prisma.project.update({ where: { id: target.id }, data: { status: 'open' } });
    await prisma.project.update({ where: { id: source.id }, data: { status: 'closed' } });
    expect((await request(app).post(api(`/tasks/${task.body.data.id}/copy`)).set(auth).send({ project_id: target.id })).status).toBe(201);
    expect((await request(app).post(api(`/tasks/${task.body.data.id}/copy`)).set(auth).send({})).status).toBe(409);
  });

  it('requires the create permission on tasks', async () => {
    const { auth: admin } = await loginAs(app, 'admin');
    const { auth: resource } = await loginAs(app, 'resource');
    const { id } = await project(admin);
    const task = await request(app).post(api(`/projects/${id}/tasks`)).set(admin).send({ name: 'A' });
    expect((await request(app).post(api(`/tasks/${task.body.data.id}/copy`)).set(resource).send({})).status).toBe(403);
  });
});

describe('project counts for the tab badges (feedback 28)', () => {
  it('counts open tasks, active issues and the other sub-modules', async () => {
    const { auth } = await loginAs(app, 'admin');
    const { id } = await project(auth);
    const done = await request(app).post(api(`/projects/${id}/tasks`)).set(auth).send({ name: 'Done', status: 'completed' });
    await request(app).post(api(`/projects/${id}/tasks`)).set(auth).send({ name: 'Open' });
    await request(app).post(api(`/projects/${id}/tasks`)).set(auth).send({ name: 'Paused', status: 'paused' });
    await request(app).post(api(`/projects/${id}/interventions`)).set(auth).send({ date: '2027-03-01', description: 'I1' });
    await request(app).post(api(`/projects/${id}/issues`)).set(auth).send({ title: 'Aperta' });
    const closedIssue = await request(app).post(api(`/projects/${id}/issues`)).set(auth).send({ title: 'Chiusa' });
    await request(app).put(api(`/projects/${id}/issues/${closedIssue.body.data.id}`)).set(auth).send({ status: 'chiusa' });
    await request(app).post(api(`/projects/${id}/updates`)).set(auth).send({ title: 'U' });
    await request(app).post(api(`/projects/${id}/offers`)).set(auth).send({ title: 'O' });
    await request(app).post(api(`/tasks/${done.body.data.id}/comments`)).set(auth).send({ content: 'ciao' });

    const res = await request(app).get(api(`/projects/${id}/counts`)).set(auth);
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({
      open_tasks: 2,
      tasks: 3,
      interventions: 1,
      active_issues: 1,
      attachments: 0,
      meetings: 0,
      offers: 1,
      updates: 1,
      comments: 1,
    });
  });

  it('returns null for sections the role cannot read', async () => {
    const { auth: admin } = await loginAs(app, 'admin');
    const { id } = await project(admin);
    await request(app).post(api(`/projects/${id}/tasks`)).set(admin).send({ name: 'Open' });
    const { auth } = await loginAs(app, 'resource');
    const res = await request(app).get(api(`/projects/${id}/counts`)).set(auth);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      open_tasks: 1,
      interventions: null,
      active_issues: null,
      attachments: null,
      offers: null,
      meetings: 0,
      updates: 0,
    });
    expect((await request(app).get(api('/projects/99999/counts')).set(admin)).status).toBe(404);
  });
});

describe('drag-and-drop ordering and assignment (feedback 50)', () => {
  const task = async (auth: Auth, projectId: number, name: string, body: Record<string, unknown> = {}) => {
    const res = await request(app).post(api(`/projects/${projectId}/tasks`)).set(auth).send({ name, ...body });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    return res.body.data as { id: number };
  };
  const move = (auth: Auth, id: number, body: Record<string, unknown>) => request(app).put(api(`/tasks/${id}/move`)).set(auth).send(body);
  /** Nomi dei task di un contenitore nell'ordine mostrato (sort_order, poi id). */
  const names = async (projectId: number, revisionId: number | null, folderId: number | null) =>
    (await prisma.task.findMany({ where: { projectId, revisionId, folderId }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] })).map((t) => t.name);

  it('places an id before another one, or at the end', () => {
    expect(placeBefore([1, 2, 3], 3, 1)).toEqual([3, 1, 2]);
    expect(placeBefore([1, 2, 3], 1, null)).toEqual([2, 3, 1]);
    expect(placeBefore([1, 2], 9, 2)).toEqual([1, 9, 2]);
    expect(placeBefore([1, 2, 3], 2, 3)).toEqual([1, 2, 3]);
    expect(placeBefore([1, 2], 3)).toEqual([1, 2, 3]);
  });

  it('reorders tasks inside a container and moves them across revisions and folders', async () => {
    const { auth } = await loginAs(app, 'admin');
    const { id } = await project(auth);
    const rev = await revision(auth, id, 'A');
    const rev2 = await revision(auth, id, 'B');
    const f = await request(app).post(api(`/projects/${id}/folders`)).set(auth).send({ name: 'F', revision_id: rev.id });
    const folderId = f.body.data.id as number;
    const a = await task(auth, id, 'a', { revision_id: rev.id });
    const b = await task(auth, id, 'b', { revision_id: rev.id });
    const c = await task(auth, id, 'c', { revision_id: rev.id });
    expect(await names(id, rev.id, null)).toEqual(['a', 'b', 'c']);

    // riordino: c prima di a; poi a in fondo
    expect((await move(auth, c.id, { before_task_id: a.id })).status).toBe(200);
    expect(await names(id, rev.id, null)).toEqual(['c', 'a', 'b']);
    expect((await move(auth, c.id, { before_task_id: null })).status).toBe(200);
    expect(await names(id, rev.id, null)).toEqual(['a', 'b', 'c']);

    // in cartella (revisione presa dalla cartella), in testa a una cartella già popolata
    const inFolder = await task(auth, id, 'x', { folder_id: folderId });
    const toFolder = await move(auth, a.id, { folder_id: folderId, before_task_id: inFolder.id });
    expect(toFolder.status, JSON.stringify(toFolder.body)).toBe(200);
    expect(toFolder.body.data).toMatchObject({ revision_id: rev.id, folder_id: folderId });
    expect(await names(id, rev.id, folderId)).toEqual(['a', 'x']);
    expect(await names(id, rev.id, null)).toEqual(['b', 'c']);

    // in un'altra revisione: esce dalla cartella e finisce nella radice della nuova revisione
    const toRev = await move(auth, a.id, { revision_id: rev2.id });
    expect(toRev.body.data).toMatchObject({ revision_id: rev2.id, folder_id: null });
    expect(await names(id, rev2.id, null)).toEqual(['a']);
    // senza revisione
    expect((await move(auth, a.id, { revision_id: null })).body.data).toMatchObject({ revision_id: null, folder_id: null });
  });

  it('rejects invalid destinations and anchors, and never changes hours or slots', async () => {
    const { auth } = await loginAs(app, 'admin');
    const { id } = await project(auth);
    const other = await project(auth);
    const rev = await revision(auth, id, 'A');
    const rev2 = await revision(auth, id, 'B');
    const f = (await request(app).post(api(`/projects/${id}/folders`)).set(auth).send({ name: 'F', revision_id: rev.id })).body.data;
    const foreign = (await request(app).post(api(`/projects/${other.id}/folders`)).set(auth).send({ name: 'X' })).body.data;
    const a = await task(auth, id, 'a', { planned_hours: 5 });
    const b = await task(auth, id, 'b', { revision_id: rev.id });

    expect((await move(auth, a.id, { folder_id: foreign.id })).status).toBe(422);
    expect((await move(auth, a.id, { revision_id: rev2.id, folder_id: f.id })).status).toBe(422);
    expect((await move(auth, a.id, { revision_id: 9999 })).status).toBe(422);
    const badAnchor = await move(auth, a.id, { revision_id: rev.id, before_task_id: a.id });
    expect(badAnchor.status).toBe(422);
    expect(badAnchor.body.error.code).toBe('INVALID_TASK_ORDER');
    expect((await move(auth, a.id, { revision_id: rev2.id, before_task_id: b.id })).status).toBe(422);
    expect((await move(auth, 99999, {})).status).toBe(404);
    expect((await move(auth, a.id, { nonsense: 1 })).status).toBe(400);
    expect((await prisma.task.findUniqueOrThrow({ where: { id: a.id } })).plannedHours).toBe(5);
  });

  it('refuses moves on closed projects and without update permission', async () => {
    const { auth } = await loginAs(app, 'admin');
    const { auth: pmAuth } = await loginAs(app, 'resource');
    const { id } = await project(auth);
    const rev = await revision(auth, id, 'A');
    const a = await task(auth, id, 'a');
    expect((await move(pmAuth, a.id, { revision_id: rev.id })).status).toBe(403);
    await request(app).put(api(`/projects/${id}/revisions/${rev.id}`)).set(auth).send({ status: 'closed' });
    const closed = await move(auth, a.id, { revision_id: rev.id });
    expect(closed.status).toBe(409);
    expect(closed.body.error.code).toBe('PROJECT_CLOSED');
  });

  it('moves folders between parents and revisions at a given position, keeping cycle and depth rules', async () => {
    const { auth } = await loginAs(app, 'admin');
    const { id } = await project(auth);
    const rev = await revision(auth, id, 'A');
    const rev2 = await revision(auth, id, 'B');
    const mk = async (name: string, body: Record<string, unknown> = {}) =>
      (await request(app).post(api(`/projects/${id}/folders`)).set(auth).send({ name, ...body })).body.data as { id: number };
    const top = await mk('Top', { revision_id: rev.id });
    const x = await mk('X', { revision_id: rev.id });
    const y = await mk('Y', { parent_id: top.id });
    const z = await mk('Z', { parent_id: top.id });
    const put = (folderId: number, body: Record<string, unknown>) => request(app).put(api(`/folders/${folderId}`)).set(auth).send(body);
    const order = async (parentId: number | null, revisionId: number | null) =>
      (await prisma.taskFolder.findMany({ where: { projectId: id, parentId, revisionId }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] })).map((f) => f.name);

    // riordino tra fratelli
    expect((await put(z.id, { before_folder_id: y.id })).status).toBe(200);
    expect(await order(top.id, rev.id)).toEqual(['Z', 'Y']);
    // X dentro Top, prima di Y
    expect((await put(x.id, { parent_id: top.id, before_folder_id: y.id })).status).toBe(200);
    expect(await order(top.id, rev.id)).toEqual(['Z', 'X', 'Y']);
    // prima di una cartella che non è sorella
    const badOrder = await put(x.id, { before_folder_id: top.id });
    expect(badOrder.status).toBe(422);
    expect(badOrder.body.error.code).toBe('INVALID_FOLDER_ORDER');
    // ciclo
    expect((await put(top.id, { parent_id: y.id })).body.error.code).toBe('FOLDER_CYCLE');
    // radice di un'altra revisione: porta con sé sotto-cartelle e task
    const t = await task(auth, id, 't', { folder_id: y.id });
    expect((await put(top.id, { parent_id: null, revision_id: rev2.id })).status).toBe(200);
    expect((await prisma.taskFolder.findUniqueOrThrow({ where: { id: y.id } })).revisionId).toBe(rev2.id);
    expect((await prisma.task.findUniqueOrThrow({ where: { id: t.id } })).revisionId).toBe(rev2.id);
    // la creazione non accetta before_folder_id
    expect((await request(app).post(api(`/projects/${id}/folders`)).set(auth).send({ name: 'N', before_folder_id: null })).status).toBe(400);
  });
});