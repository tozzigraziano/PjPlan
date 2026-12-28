import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import request from 'supertest';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app';
import { Notifier } from '../src/services/notifier';
import { announceVersion, LAST_ANNOUNCED_VERSION_SETTING } from '../src/services/versionAnnouncement';
import { buildApp, loginAs, prisma, resetDb, testEnv } from './helpers';

const ROOT = path.resolve(__dirname, '..', '.test-db', 'system-routes');
const CHANGELOG = path.join(ROOT, 'CHANGELOG.md');
const UPDATER = path.join(ROOT, 'updater');

const savedVersion = process.env.APP_VERSION;
let fetchCalls = 0;
let releaseResponse: () => Response = () => release('v1.2.0');

function release(tag: string, extra: Record<string, unknown> = {}): Response {
  return new Response(
    JSON.stringify({ tag_name: tag, draft: false, prerelease: false, html_url: `https://github.com/o/r/releases/tag/${tag}`, published_at: '2027-02-01T00:00:00Z', body: 'Notes', ...extra }),
    { status: 200 },
  );
}

const fetchFn = (async () => {
  fetchCalls += 1;
  return releaseResponse();
}) as unknown as typeof fetch;

function build(mode: 'agent' | 'none' = 'agent') {
  // Un'app nuova = una cache del controllo nuova
  return createApp({
    env: testEnv({ UPDATER_MODE: mode, UPDATER_DIR: UPDATER, CHANGELOG_PATH: CHANGELOG, GITHUB_REPO: 'o/r' }),
    prisma,
    fetchFn,
  });
}

async function heartbeat(lastSeen = new Date()) {
  await writeFile(path.join(UPDATER, 'agent.json'), JSON.stringify({ last_seen: lastSeen.toISOString(), agent_version: '1', platform: 'linux' }));
}

beforeEach(async () => {
  await resetDb();
  await rm(ROOT, { recursive: true, force: true });
  await mkdir(UPDATER, { recursive: true });
  await writeFile(
    CHANGELOG,
    '# Changelog\n\n## [Unreleased]\n\n### Aggiunto\n- Futuro.\n\n## [1.1.0] - 2027-01-15\n\n### Aggiunto\n- Novita 1.1.\n\n## [1.0.0] - 2026-12-28\n\n### Corretto\n- Errore 1.0.\n',
  );
  process.env.APP_VERSION = '1.0.0';
  fetchCalls = 0;
  releaseResponse = () => release('v1.2.0');
});
afterEach(() => {
  if (savedVersion === undefined) delete process.env.APP_VERSION;
  else process.env.APP_VERSION = savedVersion;
});
afterAll(async () => {
  await rm(ROOT, { recursive: true, force: true });
  await prisma.$disconnect();
});

describe('GET /system/version and /system/release-notes', () => {
  it('requires authentication but no specific permission', async () => {
    const app = build();
    expect((await request(app).get('/api/v1/system/version')).status).toBe(401);
    expect((await request(app).get('/api/v1/system/release-notes')).status).toBe(401);

    const { auth } = await loginAs(app, 'resource');
    const res = await request(app).get('/api/v1/system/version').set(auth);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ version: '1.0.0', commit: null, updater_mode: 'agent' });
    expect(res.body.data.release_notes).toEqual({
      version: '1.0.0',
      date: '2026-12-28',
      sections: [{ type: 'fixed', title: 'Corretto', items: ['Errore 1.0.'] }],
    });
  });

  it('lists the latest versions and tolerates a missing changelog', async () => {
    const app = build();
    const { auth } = await loginAs(app, 'resource');
    const notes = await request(app).get('/api/v1/system/release-notes?limit=1').set(auth);
    expect(notes.body.data.releases.map((r: { version: string }) => r.version)).toEqual(['1.1.0']);
    expect(notes.body.data.current_version).toBe('1.0.0');
    expect((await request(app).get('/api/v1/system/release-notes?limit=0').set(auth)).status).toBe(400);

    await rm(CHANGELOG);
    const version = await request(app).get('/api/v1/system/version').set(auth);
    expect(version.status).toBe(200);
    expect(version.body.data.release_notes).toBeNull();
    expect((await request(app).get('/api/v1/system/release-notes').set(auth)).body.data.releases).toEqual([]);
  });
});

describe('GET /system/update', () => {
  it('is reserved to who can read settings', async () => {
    const app = build();
    expect((await request(app).get('/api/v1/system/update')).status).toBe(401);
    for (const role of ['resource', 'project_manager', 'department_manager'] as const) {
      const { auth } = await loginAs(app, role);
      expect((await request(app).get('/api/v1/system/update').set(auth)).status).toBe(403);
    }
    expect(fetchCalls).toBe(0);
  });

  it('reports the latest release, the agent and the update status', async () => {
    const app = build();
    await heartbeat();
    await writeFile(path.join(UPDATER, 'update.log'), 'one\ntwo\n');
    const { auth } = await loginAs(app, 'admin');
    const res = await request(app).get('/api/v1/system/update').set(auth);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      current: { version: '1.0.0' },
      updater_mode: 'agent',
      latest: { version: '1.2.0', url: 'https://github.com/o/r/releases/tag/v1.2.0', notes: 'Notes' },
      update_available: true,
      check_error: null,
      agent: { alive: true },
      in_progress: false,
      status: { state: 'idle' },
      log: ['one', 'two'],
    });

    // la cache evita nuove richieste; ?refresh=true e' limitato a una al minuto
    await request(app).get('/api/v1/system/update').set(auth);
    await request(app).get('/api/v1/system/update?refresh=true').set(auth);
    expect(fetchCalls).toBe(1);
  });

  it('reports check errors without failing', async () => {
    const app = build('none');
    releaseResponse = () => new Response('{}', { status: 403 });
    const { auth } = await loginAs(app, 'admin');
    const res = await request(app).get('/api/v1/system/update').set(auth);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ latest: null, update_available: false, check_error: 'RATE_LIMITED', agent: null, log: [] });
  });

  it('does not offer an update when already up to date', async () => {
    const app = build();
    process.env.APP_VERSION = '1.2.0';
    const { auth } = await loginAs(app, 'admin');
    expect((await request(app).get('/api/v1/system/update').set(auth)).body.data.update_available).toBe(false);
  });
});

describe('POST /system/update', () => {
  const start = (app: ReturnType<typeof build>, auth: { Authorization: string }, body: unknown = { target_version: '1.2.0' }) =>
    request(app).post('/api/v1/system/update').set(auth).send(body as object);

  it('is reserved to who can update settings', async () => {
    const app = build();
    await heartbeat();
    expect((await request(app).post('/api/v1/system/update').send({ target_version: '1.2.0' })).status).toBe(401);
    const { auth } = await loginAs(app, 'project_manager');
    expect((await start(app, auth)).status).toBe(403);
    await expect(readFile(path.join(UPDATER, 'request.json'))).rejects.toThrow();

    // chi ha solo settings/read puo' vedere ma non avviare
    await prisma.rolePermission.upsert({
      where: { role_resourceKey: { role: 'project_manager', resourceKey: 'settings' } },
      create: { role: 'project_manager', resourceKey: 'settings', canRead: true },
      update: { canRead: true, canUpdate: false },
    });
    expect((await request(app).get('/api/v1/system/update').set(auth)).status).toBe(200);
    expect((await start(app, auth)).status).toBe(403);
  });

  it('starts an update: 202, request file and history', async () => {
    const app = build();
    await heartbeat();
    const { auth } = await loginAs(app, 'admin');
    const res = await start(app, auth);
    expect(res.status).toBe(202);
    expect(res.body.data).toMatchObject({ target_version: '1.2.0' });

    const file = JSON.parse(await readFile(path.join(UPDATER, 'request.json'), 'utf8')) as Record<string, string>;
    expect(file).toMatchObject({ id: res.body.data.id, target_version: '1.2.0', from_version: '1.0.0', requested_by: 'admin@test.local' });
    const history = JSON.parse((await readFile(path.join(UPDATER, 'history.jsonl'), 'utf8')).trim()) as Record<string, string>;
    expect(history).toMatchObject({ event: 'requested', id: file.id, from_version: '1.0.0', to_version: '1.2.0' });

    const status = await request(app).get('/api/v1/system/update').set(auth);
    expect(status.body.data).toMatchObject({ in_progress: true, pending_request: { id: file.id } });
    const second = await start(app, auth);
    expect(second.status).toBe(409);
    expect(second.body.error.code).toBe('UPDATE_IN_PROGRESS');
  });

  it('rejects concurrent requests with a single winner', async () => {
    const app = build();
    await heartbeat();
    const { auth } = await loginAs(app, 'admin');
    const statuses = (await Promise.all([start(app, auth), start(app, auth), start(app, auth)])).map((r) => r.status);
    expect(statuses.filter((s) => s === 202)).toHaveLength(1);
    expect(statuses.filter((s) => s === 409)).toHaveLength(2);
  });

  it('is refused when updates are disabled or the agent is not alive', async () => {
    const { auth } = await loginAs(build(), 'admin');
    const disabled = await start(build('none'), auth);
    expect(disabled.status).toBe(409);
    expect(disabled.body.error.code).toBe('UPDATER_DISABLED');

    const app = build();
    const noAgent = await start(app, auth);
    expect(noAgent.status).toBe(409);
    expect(noAgent.body.error.code).toBe('UPDATER_UNAVAILABLE');
    await heartbeat(new Date(Date.now() - 5 * 60_000));
    expect((await start(app, auth)).body.error.code).toBe('UPDATER_UNAVAILABLE');
  });

  it('accepts only the latest release when newer than the current version', async () => {
    const app = build();
    await heartbeat();
    const { auth } = await loginAs(app, 'admin');
    for (const target of ['1.1.0', '1.0.0', '0.9.0', '9.9.9', '1.2.0 ; rm -rf /', '../1.2.0', 'latest']) {
      const res = await start(app, auth, { target_version: target });
      expect(res.status, target).toBe(422);
      expect(res.body.error.code).toBe('INVALID_TARGET_VERSION');
    }
    expect((await start(app, auth, { target_version: '1.2.0', extra: true })).status).toBe(400);
    expect((await start(app, auth, {})).status).toBe(400);

    process.env.APP_VERSION = '1.2.0';
    expect((await start(app, auth)).status).toBe(422);
    await expect(readFile(path.join(UPDATER, 'request.json'))).rejects.toThrow();
  });

  it('refuses when the latest release cannot be verified', async () => {
    const app = build();
    await heartbeat();
    releaseResponse = () => new Response('{}', { status: 404 });
    const { auth } = await loginAs(app, 'admin');
    expect((await start(app, auth)).status).toBe(422);
  });
});

describe('announceVersion', () => {
  const stored = async () => (await prisma.setting.findUnique({ where: { key: LAST_ANNOUNCED_VERSION_SETTING } }))?.value;
  const deps = () => ({ prisma, notifier: new Notifier(prisma) });
  const count = () => prisma.notification.count({ where: { type: 'app_updated' } });

  it('saves the first version silently', async () => {
    expect(await announceVersion(deps(), '1.0.0')).toBe('first-install');
    expect(await stored()).toBe('1.0.0');
    expect(await count()).toBe(0);
  });

  it('does nothing without a valid APP_VERSION', async () => {
    delete process.env.APP_VERSION;
    expect(await announceVersion(deps())).toBe('skipped');
    expect(await announceVersion(deps(), 'dev')).toBe('skipped');
    expect(await stored()).toBeUndefined();
  });

  it('notifies every active user once on upgrade and delivers it in real time', async () => {
    await announceVersion(deps(), '1.0.0');
    await prisma.user.update({ where: { email: 'dm@test.local' }, data: { isActive: false } });
    const active = await prisma.user.count({ where: { isActive: true } });
    const target = await prisma.user.findUniqueOrThrow({ where: { email: 'admin@test.local' } });
    const notifier = new Notifier(prisma);
    const pushed = vi.fn();
    notifier.subscribe(target.id, pushed);

    expect(await announceVersion({ prisma, notifier }, '1.1.0')).toBe('announced');
    const rows = await prisma.notification.findMany({ where: { type: 'app_updated' } });
    expect(rows).toHaveLength(active);
    expect(rows.every((row) => row.link === '/whats-new' && row.message === 'Application updated to version 1.1.0')).toBe(true);
    expect(rows.some((row) => row.userId !== target.id)).toBe(true);
    expect(pushed).toHaveBeenCalledTimes(1);
    expect(await stored()).toBe('1.1.0');

    // riavvio con la stessa versione o downgrade: nessun doppione
    expect(await announceVersion(deps(), '1.1.0')).toBe('unchanged');
    expect(await announceVersion(deps(), '1.0.5')).toBe('unchanged');
    expect(await count()).toBe(active);
    expect(await stored()).toBe('1.1.0');
  });

  it('never throws', async () => {
    const broken = { prisma: { setting: { findUnique: () => Promise.reject(new Error('db down')) } }, notifier: new Notifier(prisma) };
    expect(await announceVersion(broken as never, '1.0.0')).toBe('error');
  });

  it('keeps the setting out of the public settings API', async () => {
    const app = build();
    const { auth } = await loginAs(app, 'admin');
    const res = await request(app).get(`/api/v1/settings/${LAST_ANNOUNCED_VERSION_SETTING}`).set(auth);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('UNKNOWN_SETTING');
  });
});
