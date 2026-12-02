import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import WebSocket from 'ws';
import { createHttpServer } from '../src/http';
import { WS_CLOSE_UNAUTHORIZED } from '../src/services/websocket';
import { buildApp, loginAs, prisma, resetDb } from './helpers';

const app = buildApp();
let server: Server;
let wsUrl: string;
const sockets: WebSocket[] = [];

beforeEach(async () => {
  await resetDb();
  server = createHttpServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  wsUrl = `ws://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1/ws`;
});

afterEach(async () => {
  for (const ws of sockets.splice(0)) ws.terminate();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});
afterAll(() => prisma.$disconnect());

interface Message {
  type: string;
  data?: Record<string, unknown>;
}

/** Apre il WebSocket e raccoglie i messaggi ricevuti. */
function connect(url: string) {
  const ws = new WebSocket(url);
  sockets.push(ws);
  const messages: Message[] = [];
  const waiters: (() => void)[] = [];
  ws.on('message', (raw) => {
    messages.push(JSON.parse(raw.toString()) as Message);
    waiters.splice(0).forEach((resolve) => resolve());
  });
  const next = async (type: string, timeoutMs = 5000): Promise<Message> => {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      const found = messages.find((m) => m.type === type);
      if (found) return found;
      const left = deadline - Date.now();
      if (left <= 0) throw new Error(`timeout waiting for ${type}`);
      await new Promise<void>((resolve) => {
        waiters.push(resolve);
        setTimeout(resolve, left);
      });
    }
  };
  const closed = new Promise<number>((resolve) => ws.once('close', (code) => resolve(code)));
  return { ws, messages, next, closed };
}

async function postMention(mention: string) {
  const { auth } = await loginAs(app, 'admin');
  const project = await prisma.project.create({ data: { name: 'P' } });
  const task = await prisma.task.create({ data: { projectId: project.id, name: 'Task' } });
  return request(app).post(`/api/v1/tasks/${task.id}/comments`).set(auth).send({ content: mention });
}

describe('WebSocket notifications', () => {
  it('pushes a mention notification in real time only to the mentioned user (token in the query string)', async () => {
    const pm = await loginAs(app, 'project_manager');
    const dm = await loginAs(app, 'department_manager');
    const pmClient = connect(`${wsUrl}?token=${pm.accessToken}`);
    const dmClient = connect(`${wsUrl}?token=${dm.accessToken}`);
    await pmClient.next('ready');
    await dmClient.next('ready');

    const res = await postMention('Ciao @pm, serve una revisione');
    expect(res.status).toBe(201);

    const pushed = await pmClient.next('notification');
    expect(pushed.data).toMatchObject({ type: 'mention', is_read: false, user_id: (await prisma.user.findUniqueOrThrow({ where: { email: 'pm@test.local' } })).id });
    expect(String(pushed.data?.message)).toContain('admin@test.local');
    // il record è anche salvato e coincide con quello recapitato
    const stored = await prisma.notification.findMany({ where: { type: 'mention' } });
    expect(stored.map((n) => n.id)).toEqual([pushed.data?.id]);
    expect(dmClient.messages.map((m) => m.type)).toEqual(['ready']);
  });

  it('supports authentication with the first message', async () => {
    const pm = await loginAs(app, 'project_manager');
    const client = connect(wsUrl);
    await new Promise((resolve) => client.ws.once('open', resolve));
    client.ws.send(JSON.stringify({ type: 'auth', token: pm.accessToken }));
    await client.next('ready');

    await postMention('@pm ping');
    expect((await client.next('notification')).data).toMatchObject({ type: 'mention' });
  });

  it('rejects connections with an invalid token or without authenticating', async () => {
    const bad = new WebSocket(`${wsUrl}?token=not-a-token`);
    sockets.push(bad);
    const status = await new Promise<number>((resolve) => {
      bad.once('unexpected-response', (_req, res) => resolve(res.statusCode ?? 0));
      bad.once('error', () => undefined);
    });
    expect(status).toBe(401);

    const wrongMessage = connect(wsUrl);
    await new Promise((resolve) => wrongMessage.ws.once('open', resolve));
    wrongMessage.ws.send(JSON.stringify({ type: 'auth', token: 'garbage' }));
    expect(await wrongMessage.closed).toBe(WS_CLOSE_UNAUTHORIZED);
    expect(wrongMessage.messages).toEqual([]);

    const other = new WebSocket(`ws://127.0.0.1:${(server.address() as AddressInfo).port}/other`);
    sockets.push(other);
    await new Promise((resolve) => other.once('error', resolve));
  });

  it('rejects a token of a deactivated user', async () => {
    const pm = await loginAs(app, 'project_manager');
    await prisma.user.update({ where: { email: 'pm@test.local' }, data: { isActive: false } });
    const ws = new WebSocket(`${wsUrl}?token=${pm.accessToken}`);
    sockets.push(ws);
    const status = await new Promise<number>((resolve) => {
      ws.once('unexpected-response', (_req, res) => resolve(res.statusCode ?? 0));
      ws.once('error', () => undefined);
    });
    expect(status).toBe(401);
  });
});
