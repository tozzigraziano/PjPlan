import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { hashPassword } from '../src/lib/password';
import { parseMentionTokens } from '../src/lib/mentions';
import { PASSWORD, buildApp, createResource, createResourceType, linkUserToResource, loginAs, prisma, resetDb, USERS } from './helpers';

const app = buildApp();

beforeEach(resetDb);
afterAll(() => prisma.$disconnect());

const user = (email: string) => prisma.user.findUniqueOrThrow({ where: { email } });

async function setup() {
  const { auth } = await loginAs(app, 'admin');
  const project = await prisma.project.create({ data: { name: 'Impianto' } });
  const task = await prisma.task.create({
    data: { projectId: project.id, name: 'Montaggio', plannedHours: 8, remainingHours: 8 },
  });
  return { auth, project, task, url: `/api/v1/tasks/${task.id}/comments` };
}

const notificationsOf = async (email: string) => (await prisma.notification.findMany({ where: { userId: (await user(email)).id } }));

describe('mention parsing rule', () => {
  it('extracts local parts and full emails, ignoring plain email addresses and trailing punctuation', () => {
    expect(parseMentionTokens('Ciao @Mario.Rossi, vedi con @anna. Scrivi a info@azienda.it o @luca@azienda.it.')).toEqual([
      'mario.rossi',
      'anna',
      'luca@azienda.it',
    ]);
    expect(parseMentionTokens('nessuna menzione: a@b.it, @')).toEqual([]);
  });
});

describe('task comments with @mentions', () => {
  it('stores mentions (text + explicit ids) and notifies each mentioned user except the author', async () => {
    const { auth, url, task } = await setup();
    const resourceUser = await user(USERS.resource);
    await prisma.user.create({
      data: { email: 'pm@other.local', passwordHash: await hashPassword(PASSWORD, 12), role: 'project_manager' },
    });
    await prisma.user.create({
      data: { email: 'gone@test.local', passwordHash: 'x', role: 'resource', isActive: false },
    });

    // @pm è ambiguo (pm@test.local e pm@other.local): ignorato; @dm.. valido; @admin è l'autore; gone è disattivato
    const created = await request(app)
      .post(url)
      .set(auth)
      .send({ content: 'Ciao @pm, @dm. Anche @admin e @gone. Scrivi a resource@test.local', mentions: [resourceUser.id] });
    expect(created.status).toBe(201);
    expect(created.body.data.mentions.map((m: { email: string }) => m.email).sort()).toEqual(['dm@test.local', 'resource@test.local']);

    const full = await request(app).post(url).set(auth).send({ content: 'Per @pm@other.local' });
    expect(full.body.data.mentions.map((m: { email: string }) => m.email)).toEqual(['pm@other.local']);

    expect(await notificationsOf(USERS.department_manager)).toEqual([
      expect.objectContaining({ type: 'mention', link: `/tasks/${task.id}`, isRead: false }),
    ]);
    expect(await notificationsOf(USERS.resource)).toHaveLength(1);
    expect(await notificationsOf('pm@other.local')).toHaveLength(1);
    expect(await notificationsOf(USERS.project_manager)).toHaveLength(0);
    expect(await notificationsOf(USERS.admin)).toHaveLength(0);

    const invalid = await request(app).post(url).set(auth).send({ content: 'x', mentions: [9999] });
    expect(invalid.status).toBe(422);
    expect(invalid.body.error.code).toBe('INVALID_USER');
    const list = await request(app).get(url).set(auth);
    expect(list.body.data).toHaveLength(2);
    expect(list.body.data[0]).toMatchObject({ author_email: USERS.admin });
  });

  it('lets the author edit/delete their own comment and others only with the permission; notifies only new mentions', async () => {
    const { auth, url } = await setup();
    const { auth: resourceAuth } = await loginAs(app, 'resource');
    const { auth: dmAuth } = await loginAs(app, 'department_manager');

    const mine = await request(app).post(url).set(resourceAuth).send({ content: 'Prima @pm' });
    expect(mine.status).toBe(201);
    const adminComment = await request(app).post(url).set(auth).send({ content: 'Nota admin' });

    const edited = await request(app).put(`/api/v1/comments/${mine.body.data.id}`).set(resourceAuth).send({ content: 'Ora @pm e @dm' });
    expect(edited.status).toBe(200);
    expect(edited.body.data.mentions.map((m: { email: string }) => m.email).sort()).toEqual(['dm@test.local', 'pm@test.local']);
    // pm già menzionato: nessuna seconda notifica; dm è nuovo
    expect(await notificationsOf(USERS.project_manager)).toHaveLength(1);
    expect(await notificationsOf(USERS.department_manager)).toHaveLength(1);
    const removed = await request(app).put(`/api/v1/comments/${mine.body.data.id}`).set(resourceAuth).send({ content: 'Solo @dm' });
    expect(removed.body.data.mentions.map((m: { email: string }) => m.email)).toEqual(['dm@test.local']);

    // il ruolo resource non ha update/delete su task_comments: non può toccare i commenti altrui
    const denied = await request(app).put(`/api/v1/comments/${adminComment.body.data.id}`).set(resourceAuth).send({ content: 'x' });
    expect(denied.status).toBe(403);
    expect((await request(app).delete(`/api/v1/comments/${adminComment.body.data.id}`).set(resourceAuth)).status).toBe(403);
    // il department_manager ha il permesso (rcud)
    expect((await request(app).delete(`/api/v1/comments/${adminComment.body.data.id}`).set(dmAuth)).status).toBe(200);
    expect((await request(app).delete(`/api/v1/comments/${mine.body.data.id}`).set(resourceAuth)).status).toBe(200);
    expect(await prisma.commentMention.count()).toBe(0);
  });

  it('blocks comment writes on a closed project', async () => {
    const { auth, url, project } = await setup();
    const created = await request(app).post(url).set(auth).send({ content: 'ok' });
    await prisma.project.update({ where: { id: project.id }, data: { status: 'closed' } });
    const post = await request(app).post(url).set(auth).send({ content: 'x' });
    expect(post.status).toBe(409);
    expect(post.body.error.code).toBe('PROJECT_CLOSED');
    expect((await request(app).put(`/api/v1/comments/${created.body.data.id}`).set(auth).send({ content: 'y' })).status).toBe(409);
    expect((await request(app).delete(`/api/v1/comments/${created.body.data.id}`).set(auth)).status).toBe(409);
  });
});

describe('notifications API', () => {
  it('lists only the current user notifications and supports unread filter, read and read-all', async () => {
    const { auth, url } = await setup();
    await request(app).post(url).set(auth).send({ content: '@pm uno' });
    await request(app).post(url).set(auth).send({ content: '@pm due' });
    await request(app).post(url).set(auth).send({ content: '@dm tre' });

    const { auth: pmAuth } = await loginAs(app, 'project_manager');
    const all = await request(app).get('/api/v1/notifications').set(pmAuth);
    expect(all.body.data).toHaveLength(2);
    expect(all.body.data[0]).toMatchObject({ type: 'mention', is_read: false });
    expect(all.body.data[0].message).toContain(USERS.admin);

    const first = all.body.data[0].id as number;
    const read = await request(app).put(`/api/v1/notifications/${first}/read`).set(pmAuth);
    expect(read.body.data.is_read).toBe(true);
    expect((await request(app).get('/api/v1/notifications?unread=true').set(pmAuth)).body.data).toHaveLength(1);

    // le notifiche altrui non sono accessibili
    const { auth: dmAuth } = await loginAs(app, 'department_manager');
    const dmNotification = (await request(app).get('/api/v1/notifications').set(dmAuth)).body.data[0].id as number;
    expect((await request(app).put(`/api/v1/notifications/${dmNotification}/read`).set(pmAuth)).status).toBe(404);

    const readAll = await request(app).put('/api/v1/notifications/read-all').set(pmAuth);
    expect(readAll.body.data).toEqual({ updated: 1 });
    expect((await request(app).get('/api/v1/notifications?unread=true').set(pmAuth)).body.data).toEqual([]);
    expect((await request(app).get('/api/v1/notifications?unread=true').set(dmAuth)).body.data).toHaveLength(1);
  });
});

describe('notifications generated by other modules', () => {
  it('notifies the requester when a leave request is approved or rejected', async () => {
    const type = await createResourceType();
    const resource = await createResource(type.id);
    await linkUserToResource('resource', resource.id);
    const { auth: resourceAuth } = await loginAs(app, 'resource');
    const { auth } = await loginAs(app, 'admin');

    const first = await request(app).post('/api/v1/leave-requests').set(resourceAuth).send({ type: 'ferie', start_date: '2027-08-02', end_date: '2027-08-06' });
    const second = await request(app).post('/api/v1/leave-requests').set(resourceAuth).send({ type: 'permesso', start_date: '2027-09-01', start_time: '09:00', end_time: '11:00' });
    await request(app).put(`/api/v1/leave-requests/${first.body.data.id}/approve`).set(auth).send({});
    await request(app).put(`/api/v1/leave-requests/${second.body.data.id}/reject`).set(auth).send({ admin_notes: 'no' });

    const mine = await request(app).get('/api/v1/notifications').set(resourceAuth);
    expect(mine.body.data.map((n: { type: string }) => n.type).sort()).toEqual(['leave_approved', 'leave_rejected']);
    expect(mine.body.data.find((n: { type: string }) => n.type === 'leave_approved').message).toContain('2027-08-02');
    expect(await notificationsOf(USERS.admin)).toHaveLength(0);
  });

  it('notifies task owner and project manager (not the actor) when logged hours exceed planned hours', async () => {
    const { auth, task, project } = await setup();
    const type = await createResourceType();
    const resource = await createResource(type.id);
    const pm = await user(USERS.project_manager);
    const dm = await user(USERS.department_manager);
    await prisma.project.update({ where: { id: project.id }, data: { projectManagerId: pm.id } });
    await prisma.task.update({ where: { id: task.id }, data: { taskOwnerId: dm.id } });
    const logs = `/api/v1/tasks/${task.id}/time-logs`;

    await request(app).post(logs).set(auth).send({ resource_id: resource.id, date: '2027-03-01', hours: 8 });
    expect(await prisma.notification.count()).toBe(0);
    await request(app).post(logs).set(auth).send({ resource_id: resource.id, date: '2027-03-02', hours: 1 });
    await request(app).post(logs).set(auth).send({ resource_id: resource.id, date: '2027-03-03', hours: 1 });

    for (const email of [USERS.project_manager, USERS.department_manager]) {
      expect(await notificationsOf(email)).toEqual([
        expect.objectContaining({ type: 'task_over_planned', link: `/tasks/${task.id}` }),
      ]);
    }
    expect(await prisma.notification.count()).toBe(2);
  });

  it('notifies about assignment conflicts only when the summed hours exceed the resource capacity', async () => {
    const { auth, task, project } = await setup();
    const type = await createResourceType();
    const resource = await createResource(type.id);
    const pm = await user(USERS.project_manager);
    await prisma.project.update({ where: { id: project.id }, data: { projectManagerId: pm.id } });
    const other = await prisma.task.create({ data: { projectId: project.id, name: 'Altro', plannedHours: 40, remainingHours: 40 } });
    const slot = { resource_id: resource.id, start_date: '2027-03-01', end_date: '2027-03-05', allocated_hours: 20 };

    const first = await request(app).post(`/api/v1/tasks/${other.id}/slots`).set(auth).send(slot);
    expect(first.body.data.warnings).toEqual([]);
    // 4 + 4 ore al giorno: sovrapposti ma entro le 8 ore → nessun avviso né notifica
    const within = await request(app).post(`/api/v1/tasks/${task.id}/slots`).set(auth).send(slot);
    expect(within.body.data.warnings.map((w: { code: string }) => w.code)).not.toContain('RESOURCE_OVERLOAD');
    expect(await notificationsOf(USERS.project_manager)).toEqual([]);

    // 4 + 4 + 8 ore al giorno: sovraccarico → notifica
    const over = await request(app)
      .post(`/api/v1/tasks/${task.id}/slots`)
      .set(auth)
      .send({ ...slot, allocated_hours: 40 });
    expect(over.body.data.warnings.map((w: { code: string }) => w.code)).toContain('RESOURCE_OVERLOAD');

    expect(await notificationsOf(USERS.project_manager)).toEqual([
      expect.objectContaining({ type: 'assignment_conflict', link: `/tasks/${task.id}` }),
    ]);
  });
});
