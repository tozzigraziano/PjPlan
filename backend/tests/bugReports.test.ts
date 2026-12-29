import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { detectScreenshotMime, isStoredScreenshotName } from '../src/lib/bugReportFiles';
import { USERS, buildApp, loginAs, prisma, resetDb } from './helpers';

const root = path.resolve(__dirname, '..', '.test-db', `bug-reports-${process.pid}`);
const storageDir = path.join(root, 'storage');
const screenshotDir = path.join(storageDir, 'bug-reports');

const app = buildApp({ ATTACHMENTS_DIR: storageDir });
const smallApp = buildApp({ ATTACHMENTS_DIR: storageDir, BUG_REPORT_SCREENSHOT_MAX_MB: '0.001' });

// PNG 1x1 valido
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.from([0x1a, 0, 0, 0]), Buffer.from('WEBPVP8 ')]);

beforeAll(() => {
  rmSync(root, { recursive: true, force: true });
  mkdirSync(root, { recursive: true });
});
afterAll(async () => {
  rmSync(root, { recursive: true, force: true });
  await prisma.$disconnect();
});
beforeEach(async () => {
  await resetDb();
  rmSync(storageDir, { recursive: true, force: true });
});

const storedFiles = (): string[] => (existsSync(screenshotDir) ? readdirSync(screenshotDir) : []);
const base = '/api/v1/bug-reports';
const payload = { title: 'Il planner non carica', description: 'Dopo il filtro la pagina resta bianca', page_url: '/planning?project=3', page_title: 'Pianificazione' };

const notificationsOf = (email: string) =>
  prisma.notification.findMany({ where: { user: { email }, type: 'bug_report' } });

describe('screenshot format detection', () => {
  it('recognizes png, jpeg and webp from the magic bytes and nothing else', () => {
    expect(detectScreenshotMime(PNG)).toBe('image/png');
    expect(detectScreenshotMime(JPEG)).toBe('image/jpeg');
    expect(detectScreenshotMime(WEBP)).toBe('image/webp');
    expect(detectScreenshotMime(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBeNull();
    expect(detectScreenshotMime(Buffer.from('GIF89a......'))).toBeNull();
    expect(detectScreenshotMime(Buffer.from('RIFF....WAVEfmt '))).toBeNull();
    expect(detectScreenshotMime(Buffer.alloc(0))).toBeNull();
  });

  it('accepts only server generated stored names', () => {
    expect(isStoredScreenshotName('0b8f0d7e-5c1f-4e0a-9a53-0a8d1b2c3d4e.png')).toBe(true);
    expect(isStoredScreenshotName('../0b8f0d7e-5c1f-4e0a-9a53-0a8d1b2c3d4e.png')).toBe(false);
    expect(isStoredScreenshotName('0b8f0d7e-5c1f-4e0a-9a53-0a8d1b2c3d4e.svg')).toBe(false);
    expect(isStoredScreenshotName('report.png')).toBe(false);
  });
});

describe('submitting a bug report', () => {
  it('lets every authenticated role submit without special permissions and notifies only the active admins', async () => {
    await prisma.user.create({
      data: { email: 'admin2@test.local', passwordHash: 'x', role: 'admin' },
    });
    await prisma.user.create({
      data: { email: 'admin-off@test.local', passwordHash: 'x', role: 'admin', isActive: false },
    });
    for (const role of ['resource', 'project_manager', 'department_manager', 'admin'] as const) {
      const { auth } = await loginAs(app, role);
      const res = await request(app).post(base).set(auth).send({ ...payload, context: { language: 'it', theme: 'dark' } });
      expect(res.status).toBe(201);
      expect(res.body.data).toMatchObject({
        title: payload.title,
        description: payload.description,
        page_url: '/planning?project=3',
        page_title: 'Pianificazione',
        status: 'open',
        reporter_email: USERS[role],
        has_screenshot: false,
        screenshot_url: null,
        closed_at: null,
        context: { language: 'it', theme: 'dark' },
      });
      expect(res.body.data).not.toHaveProperty('screenshot_path');
    }

    expect(await notificationsOf(USERS.admin)).toHaveLength(4);
    expect(await notificationsOf('admin2@test.local')).toHaveLength(4);
    expect(await notificationsOf('admin-off@test.local')).toHaveLength(0);
    for (const role of ['resource', 'project_manager', 'department_manager'] as const) {
      expect(await notificationsOf(USERS[role])).toHaveLength(0);
    }
    const [first] = await notificationsOf(USERS.admin);
    expect(first).toMatchObject({ link: '/admin/bug-reports', isRead: false });
    expect(first.message).toContain(payload.title);
  });

  it('requires authentication', async () => {
    expect((await request(app).post(base).send(payload)).status).toBe(401);
  });

  it('validates the body: required fields, limits, unknown fields and the context size', async () => {
    const { auth } = await loginAs(app, 'resource');
    const post = (body: unknown) => request(app).post(base).set(auth).send(body as object);
    expect((await post({ description: 'x' })).status).toBe(400);
    expect((await post({ title: 'x' })).status).toBe(400);
    expect((await post({ title: '   ', description: 'x' })).status).toBe(400);
    expect((await post({ title: 'x'.repeat(201), description: 'x' })).status).toBe(400);
    expect((await post({ title: 'x', description: 'x'.repeat(10_001) })).status).toBe(400);
    expect((await post({ title: 'x', description: 'x', status: 'closed' })).status).toBe(400);
    expect((await post({ title: 'x', description: 'x', screenshot_path: '/etc/passwd' })).status).toBe(400);
    expect((await post({ title: 'x', description: 'x', context: { big: 'y'.repeat(20_000) } })).status).toBe(400);
    expect((await post({ title: 'x', description: 'x', context: 'not-an-object' })).status).toBe(400);
    expect(await prisma.bugReport.count()).toBe(0);
    expect((await post({ title: 'ok', description: 'ok', page_url: null, context: null })).status).toBe(201);
  });
});

describe('reading and managing bug reports', () => {
  it('limits reading, closing and deleting to the bug_reports permission (admin only by default)', async () => {
    const resource = await loginAs(app, 'resource');
    const created = await request(app).post(base).set(resource.auth).send(payload);
    const id = created.body.data.id as number;

    for (const role of ['resource', 'project_manager', 'department_manager'] as const) {
      const { auth } = await loginAs(app, role);
      expect((await request(app).get(base).set(auth)).status).toBe(403);
      expect((await request(app).get(`${base}/${id}`).set(auth)).status).toBe(403);
      expect((await request(app).get(`${base}/${id}/screenshot`).set(auth)).status).toBe(403);
      expect((await request(app).put(`${base}/${id}`).set(auth).send({ status: 'closed' })).status).toBe(403);
      expect((await request(app).delete(`${base}/${id}`).set(auth)).status).toBe(403);
    }

    const admin = await loginAs(app, 'admin');
    const list = await request(app).get(base).set(admin.auth);
    expect(list.status).toBe(200);
    expect(list.body.data).toHaveLength(1);
    expect(list.body.data[0]).not.toHaveProperty('context');
    const detail = await request(app).get(`${base}/${id}`).set(admin.auth);
    expect(detail.status).toBe(200);
    expect(detail.body.data.id).toBe(id);
    expect((await request(app).get(`${base}/9999`).set(admin.auth)).status).toBe(404);

    // Una chiave di sezione concessa a un altro ruolo si applica subito, azione per azione
    await prisma.rolePermission.update({
      where: { role_resourceKey: { role: 'project_manager', resourceKey: 'bug_reports' } },
      data: { canRead: true },
    });
    const pm = await loginAs(app, 'project_manager');
    expect((await request(app).get(base).set(pm.auth)).status).toBe(200);
    expect((await request(app).put(`${base}/${id}`).set(pm.auth).send({ status: 'closed' })).status).toBe(403);
    expect((await request(app).delete(`${base}/${id}`).set(pm.auth)).status).toBe(403);
  });

  it('closes and reopens a report and filters the list by status', async () => {
    const { auth } = await loginAs(app, 'admin');
    const a = (await request(app).post(base).set(auth).send(payload)).body.data.id as number;
    await request(app).post(base).set(auth).send({ ...payload, title: 'Altro' });

    const closed = await request(app).put(`${base}/${a}`).set(auth).send({ status: 'closed' });
    expect(closed.status).toBe(200);
    expect(closed.body.data.status).toBe('closed');
    expect(closed.body.data.closed_at).not.toBeNull();
    expect((await request(app).get(`${base}?status=closed`).set(auth)).body.data).toHaveLength(1);
    expect((await request(app).get(`${base}?status=open`).set(auth)).body.data).toHaveLength(1);
    expect((await request(app).get(`${base}?status=bogus`).set(auth)).status).toBe(400);

    const reopened = await request(app).put(`${base}/${a}`).set(auth).send({ status: 'open' });
    expect(reopened.body.data).toMatchObject({ status: 'open', closed_at: null });

    // PUT strict: solo lo stato
    expect((await request(app).put(`${base}/${a}`).set(auth).send({ status: 'closed', title: 'x' })).status).toBe(400);
    expect((await request(app).put(`${base}/${a}`).set(auth).send({})).status).toBe(400);
    expect((await request(app).put(`${base}/9999`).set(auth).send({ status: 'closed' })).status).toBe(404);
  });

  it('deletes a report', async () => {
    const { auth } = await loginAs(app, 'admin');
    const id = (await request(app).post(base).set(auth).send(payload)).body.data.id as number;
    expect((await request(app).delete(`${base}/${id}`).set(auth)).body.data).toEqual({ deleted: true });
    expect((await request(app).get(`${base}/${id}`).set(auth)).status).toBe(404);
    expect((await request(app).delete(`${base}/${id}`).set(auth)).status).toBe(404);
  });
});

describe('optional screenshot', () => {
  const upload = (a: typeof app, auth: { Authorization: string }, content: Buffer, filename: string, contentType: string) =>
    request(a)
      .post(base)
      .set(auth)
      .field('title', payload.title)
      .field('description', payload.description)
      .field('page_url', '/planning')
      .field('context', JSON.stringify({ theme: 'light' }))
      .attach('file', content, { filename, contentType });

  it('stores a valid png under a server generated name and serves it as an authenticated download', async () => {
    const reporter = await loginAs(app, 'resource');
    const admin = await loginAs(app, 'admin');
    const created = await upload(app, reporter.auth, PNG, '../../evil name.png', 'image/png');
    expect(created.status).toBe(201);
    const data = created.body.data;
    expect(data).toMatchObject({ has_screenshot: true, screenshot_mime: 'image/png', screenshot_size: PNG.length, context: { theme: 'light' } });
    expect(data.screenshot_url).toBe(`/bug-reports/${data.id}/screenshot`);
    expect(JSON.stringify(data)).not.toContain(storageDir);

    const files = storedFiles();
    expect(files).toHaveLength(1);
    expect(files[0]).toMatch(/^[0-9a-f-]{36}\.png$/);
    expect(readFileSync(path.join(screenshotDir, files[0]))).toEqual(PNG);

    // Il mittente non può scaricarlo senza il permesso di lettura
    expect((await request(app).get(`${base}/${data.id}/screenshot`).set(reporter.auth)).status).toBe(403);
    const download = await request(app).get(`${base}/${data.id}/screenshot`).set(admin.auth).buffer(true);
    expect(download.status).toBe(200);
    expect(Buffer.from(download.body)).toEqual(PNG);
    expect(download.headers['content-type']).toContain('image/png');
    expect(download.headers['content-disposition']).toContain('attachment');
    expect(download.headers['x-content-type-options']).toBe('nosniff');
    expect((await request(app).get(`${base}/${data.id}/screenshot`)).status).toBe(401);
  });

  it('accepts jpeg and webp and uses the real format for the extension', async () => {
    const { auth } = await loginAs(app, 'resource');
    expect((await upload(app, auth, JPEG, 'a.jpeg', 'image/jpeg')).body.data.screenshot_mime).toBe('image/jpeg');
    expect((await upload(app, auth, WEBP, 'a.webp', 'image/webp')).body.data.screenshot_mime).toBe('image/webp');
    expect(storedFiles().map((name) => path.extname(name)).sort()).toEqual(['.jpg', '.webp']);
  });

  it('rejects fake or unsupported images with 422 and leaves nothing behind', async () => {
    const { auth } = await loginAs(app, 'resource');
    const cases: [Buffer, string, string][] = [
      [Buffer.from('<script>alert(1)</script>'), 'x.png', 'image/png'],
      [Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'), 'x.svg', 'image/svg+xml'],
      [Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'), 'x.png', 'image/png'],
      [PNG, 'x.png', 'image/jpeg'],
      [PNG, 'x.png', 'application/octet-stream'],
      [Buffer.from('GIF89a......'), 'x.gif', 'image/gif'],
    ];
    for (const [content, filename, contentType] of cases) {
      const res = await upload(app, auth, content, filename, contentType);
      expect(res.status, `${filename} ${contentType}`).toBe(422);
      expect(res.body.error.code).toBe('INVALID_SCREENSHOT');
    }
    expect(storedFiles()).toHaveLength(0);
    expect(await prisma.bugReport.count()).toBe(0);
    expect(await prisma.notification.count()).toBe(0);
  });

  it('rejects screenshots over BUG_REPORT_SCREENSHOT_MAX_MB with 413', async () => {
    const { auth } = await loginAs(smallApp, 'resource');
    const big = Buffer.concat([PNG, Buffer.alloc(5000)]);
    const res = await upload(smallApp, auth, big, 'big.png', 'image/png');
    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe('FILE_TOO_LARGE');
    expect(storedFiles()).toHaveLength(0);
    expect(await prisma.bugReport.count()).toBe(0);
  });

  it('removes the file when the multipart body is invalid', async () => {
    const { auth } = await loginAs(app, 'resource');
    const res = await request(app)
      .post(base)
      .set(auth)
      .field('title', '')
      .field('description', 'x')
      .attach('file', PNG, { filename: 'a.png', contentType: 'image/png' });
    expect(res.status).toBe(400);
    const badContext = await request(app)
      .post(base)
      .set(auth)
      .field('title', 'x')
      .field('description', 'x')
      .field('context', '{not json')
      .attach('file', PNG, { filename: 'a.png', contentType: 'image/png' });
    expect(badContext.status).toBe(400);
    expect(storedFiles()).toHaveLength(0);
  });

  it('removes the stored file when the report is deleted', async () => {
    const reporter = await loginAs(app, 'resource');
    const admin = await loginAs(app, 'admin');
    const id = (await upload(app, reporter.auth, PNG, 'a.png', 'image/png')).body.data.id as number;
    expect(storedFiles()).toHaveLength(1);
    expect((await request(app).delete(`${base}/${id}`).set(admin.auth)).status).toBe(200);
    expect(storedFiles()).toHaveLength(0);
  });

  it('answers 404 when the report has no screenshot or the file is gone', async () => {
    const reporter = await loginAs(app, 'resource');
    const admin = await loginAs(app, 'admin');
    const plain = (await request(app).post(base).set(reporter.auth).send(payload)).body.data.id as number;
    const none = await request(app).get(`${base}/${plain}/screenshot`).set(admin.auth);
    expect(none.status).toBe(404);
    expect(none.body.error.code).toBe('NO_SCREENSHOT');

    const id = (await upload(app, reporter.auth, PNG, 'a.png', 'image/png')).body.data.id as number;
    rmSync(screenshotDir, { recursive: true, force: true });
    const gone = await request(app).get(`${base}/${id}/screenshot`).set(admin.auth);
    expect(gone.status).toBe(404);
    expect(gone.body.error.code).toBe('FILE_UNAVAILABLE');
  });
});
