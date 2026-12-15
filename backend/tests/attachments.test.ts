import { mkdirSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { isInside, localPathFrom, originalNameOf, resolveStoredFile, sanitizeFileName, storedFileName } from '../src/lib/attachmentFiles';
import { buildApp, loginAs, prisma, resetDb, type Session } from './helpers';

const root = path.resolve(__dirname, '..', '.test-db', `attachments-${process.pid}`);
const storageDir = path.join(root, 'storage');
const sourceDir = path.join(root, 'source');
const outsideDir = path.join(root, 'outside');

const app = buildApp({ ATTACHMENTS_DIR: storageDir });
const smallApp = buildApp({ ATTACHMENTS_DIR: storageDir, ATTACHMENTS_MAX_MB: '0.001' });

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
  for (const dir of [storageDir, sourceDir, outsideDir]) {
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
  }
});

const storedFiles = (): string[] => readdirSync(storageDir);

async function setup() {
  const session = await loginAs(app, 'admin');
  const project = await prisma.project.create({ data: { name: 'Impianto' } });
  const task = await prisma.task.create({ data: { projectId: project.id, name: 'Montaggio', plannedHours: 10, remainingHours: 10 } });
  return { auth: session.auth, project, task, base: `/api/v1/projects/${project.id}/attachments` };
}

const putSetting = (auth: Session['auth'], key: string, value: unknown) =>
  request(app).put(`/api/v1/settings/${key}`).set(auth).send({ value });

async function enableCopy(auth: Session['auth'], roots: string[] = [sourceDir]) {
  expect((await putSetting(auth, 'attachments_mode', 'copy')).status).toBe(200);
  expect((await putSetting(auth, 'attachments_source_roots', roots)).status).toBe(200);
}

describe('file name helpers', () => {
  it('sanitizes names: no folders, control characters, hidden files or reserved Windows names', () => {
    expect(sanitizeFileName('../../etc/passwd')).toBe('passwd');
    expect(sanitizeFileName('C:\\Users\\x\\report.pdf')).toBe('report.pdf');
    expect(sanitizeFileName('..\\..\\evil.exe')).toBe('evil.exe');
    expect(sanitizeFileName('.htaccess')).toBe('htaccess');
    expect(sanitizeFileName('a<b>c|d?.txt')).toBe('a_b_c_d_.txt');
    expect(sanitizeFileName('CON.txt')).toBe('_CON.txt');
    expect(sanitizeFileName('nul')).toBe('_nul');
    expect(sanitizeFileName('relazione città è.pdf')).toBe('relazione città è.pdf');
    expect(sanitizeFileName('   ')).toBe('file');
    expect(sanitizeFileName('..')).toBe('file');
    expect(sanitizeFileName('x'.repeat(300) + '.pdf').length).toBeLessThanOrEqual(120);
    expect(sanitizeFileName('x'.repeat(300) + '.pdf').endsWith('.pdf')).toBe(true);
  });

  it('builds unique stored names that never contain a path separator and keep the original name', () => {
    const a = storedFileName('../../a.txt');
    const b = storedFileName('../../a.txt');
    expect(a).not.toBe(b);
    expect(a).toMatch(/^[0-9a-f-]{36}-a\.txt$/);
    expect(originalNameOf(path.join(storageDir, a))).toBe('a.txt');
  });

  it('detects local paths and path containment', () => {
    expect(localPathFrom('https://example.com/a.pdf')).toBeNull();
    expect(localPathFrom('relative/a.pdf')).toBeNull();
    expect(localPathFrom(sourceDir)).toBe(path.normalize(sourceDir));
    expect(localPathFrom(pathToFileURL(path.join(sourceDir, 'a.txt')).href)).toBe(path.join(sourceDir, 'a.txt'));
    expect(isInside(sourceDir, path.join(sourceDir, 'x', 'a.txt'))).toBe(true);
    expect(isInside(sourceDir, sourceDir)).toBe(true);
    expect(isInside(sourceDir, path.join(sourceDir, '..', 'outside', 'a.txt'))).toBe(false);
    expect(isInside(sourceDir, `${sourceDir}-sibling`)).toBe(false);
  });
});

describe('upload and download', () => {
  it('stores an uploaded file in the dedicated folder and serves it as an authenticated download', async () => {
    const { auth, base, project } = await setup();
    const content = Buffer.from('contenuto del documento è àèìòù');
    const created = await request(app)
      .post(base)
      .set(auth)
      .field('title', 'Capitolato')
      .field('notes', 'rev. A')
      .attach('file', content, { filename: 'Relazione città.pdf' });
    expect(created.status).toBe(201);
    const data = created.body.data;
    expect(data).toMatchObject({ title: 'Capitolato', notes: 'rev. A', file_name: 'Relazione città.pdf', stored: true, size_bytes: content.length, task_id: null });
    expect(data.download_url).toBe(`/projects/${project.id}/attachments/${data.id}/content`);
    expect(data).not.toHaveProperty('stored_path');

    expect(storedFiles()).toHaveLength(1);
    expect(path.dirname(data.file_url)).toBe(storageDir);
    expect(readFileSync(data.file_url)).toEqual(content);

    const download = await request(app).get(`${base}/${data.id}/content`).set(auth).buffer(true);
    expect(download.status).toBe(200);
    expect(Buffer.from(download.body)).toEqual(content);
    expect(download.headers['content-type']).toContain('application/octet-stream');
    expect(download.headers['x-content-type-options']).toBe('nosniff');
    expect(download.headers['content-disposition']).toMatch(/^attachment;/);
    expect(decodeURIComponent(download.headers['content-disposition'])).toContain('Relazione città.pdf');
  });

  it('accepts task-level uploads and rejects a task of another project', async () => {
    const { auth, base, task } = await setup();
    const other = await prisma.project.create({ data: { name: 'Altro' } });
    const foreign = await prisma.task.create({ data: { projectId: other.id, name: 'Estraneo' } });
    const ok = await request(app).post(base).set(auth).field('title', 'Schema').field('task_id', String(task.id)).attach('file', Buffer.from('x'), 'schema.dwg');
    expect(ok.status).toBe(201);
    expect(ok.body.data.task_id).toBe(task.id);
    const bad = await request(app).post(base).set(auth).field('title', 'X').field('task_id', String(foreign.id)).attach('file', Buffer.from('x'), 'x.txt');
    expect(bad.status).toBe(422);
    expect(bad.body.error.code).toBe('INVALID_TASK');
    expect(storedFiles()).toHaveLength(1);
  });

  it('keeps offer uploads separate, downloadable, and removes their files with the offer', async () => {
    const { auth, base, project } = await setup();
    const offer = await prisma.offer.create({ data: { projectId: project.id, title: 'Offerta' } });
    const upload = await request(app)
      .post(base)
      .set(auth)
      .field('title', 'Capitolato')
      .field('offer_id', String(offer.id))
      .attach('file', Buffer.from('contenuto'), 'capitolato.txt');
    expect(upload.status).toBe(201);
    expect(upload.body.data).toMatchObject({ offer_id: offer.id, task_id: null, stored: true, file_name: 'capitolato.txt' });
    expect(storedFiles()).toHaveLength(1);

    const download = await request(app).get(`${base}/${upload.body.data.id}/content`).set(auth);
    expect(download.status).toBe(200);
    expect((await request(app).get(`${base}?offer_id=${offer.id}`).set(auth)).body.data).toHaveLength(1);

    await request(app).delete(`${base.replace('/attachments', '/offers')}/${offer.id}`).set(auth);
    expect(await prisma.attachment.count({ where: { offerId: offer.id } })).toBe(0);
    expect(storedFiles()).toHaveLength(0);
  });

  it('rejects files over ATTACHMENTS_MAX_MB with 413 and leaves nothing behind', async () => {
    const { auth, base } = await setup();
    const res = await request(smallApp).post(base).set(auth).field('title', 'Grande').attach('file', Buffer.alloc(5000, 1), 'big.bin');
    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe('FILE_TOO_LARGE');
    expect(storedFiles()).toEqual([]);
    expect(await prisma.attachment.count()).toBe(0);
  });

  it('validates the metadata and removes the uploaded file when the save fails', async () => {
    const { auth, base } = await setup();
    const noTitle = await request(app).post(base).set(auth).attach('file', Buffer.from('x'), 'x.txt');
    expect(noTitle.status).toBe(400);
    const withPath = await request(app).post(base).set(auth).field('title', 'X').field('file_url', 'C:\\a.txt').attach('file', Buffer.from('x'), 'x.txt');
    expect(withPath.status).toBe(400);
    const wrongField = await request(app).post(base).set(auth).field('title', 'X').attach('document', Buffer.from('x'), 'x.txt');
    expect(wrongField.status).toBe(400);
    expect(wrongField.body.error.code).toBe('INVALID_UPLOAD');
    expect(storedFiles()).toEqual([]);
  });

  it('neutralizes traversal in the uploaded file name', async () => {
    const { auth, base } = await setup();
    const res = await request(app).post(base).set(auth).field('title', 'T').attach('file', Buffer.from('x'), '..\\..\\..\\evil.txt');
    expect(res.status).toBe(201);
    expect(storedFiles()).toHaveLength(1);
    expect(isInside(storageDir, res.body.data.file_url)).toBe(true);
    expect(path.dirname(res.body.data.file_url)).toBe(storageDir);
    expect(existsSync(path.join(root, 'evil.txt'))).toBe(false);
    expect(res.body.data.file_name).toBe('evil.txt');
  });

  it('requires authentication and the attachments permissions', async () => {
    const { auth, base } = await setup();
    const created = await request(app).post(base).set(auth).field('title', 'T').attach('file', Buffer.from('x'), 'x.txt');
    const id = created.body.data.id;
    expect((await request(app).get(`${base}/${id}/content`)).status).toBe(401);
    expect((await request(app).post(base).field('title', 'T').attach('file', Buffer.from('x'), 'x.txt')).status).toBe(401);

    const resource = await loginAs(app, 'resource');
    expect((await request(app).get(`${base}/${id}/content`).set(resource.auth)).status).toBe(403);
    expect((await request(app).post(base).set(resource.auth).field('title', 'T').attach('file', Buffer.from('x'), 'x.txt')).status).toBe(403);
    expect((await request(app).get('/api/v1/attachments/config').set(resource.auth)).status).toBe(403);
    expect(storedFiles()).toHaveLength(1);

    // Sola lettura: può scaricare ma non caricare né eliminare
    await prisma.rolePermission.upsert({
      where: { role_resourceKey: { role: 'resource', resourceKey: 'attachments' } },
      create: { role: 'resource', resourceKey: 'attachments', canRead: true },
      update: { canRead: true, canCreate: false, canUpdate: false, canDelete: false },
    });
    expect((await request(app).get(`${base}/${id}/content`).set(resource.auth)).status).toBe(200);
    expect((await request(app).post(base).set(resource.auth).field('title', 'T').attach('file', Buffer.from('x'), 'x.txt')).status).toBe(403);
    expect((await request(app).put(`${base}/${id}`).set(resource.auth).attach('file', Buffer.from('y'), 'y.txt')).status).toBe(403);
    expect((await request(app).delete(`${base}/${id}`).set(resource.auth)).status).toBe(403);
    expect(storedFiles()).toHaveLength(1);
  });

  it('never serves tampered or foreign stored paths and answers 404 when the file is gone', async () => {
    const { auth, base, project } = await setup();
    const secret = path.join(outsideDir, 'secret.txt');
    writeFileSync(secret, 'segreto');
    const created = await request(app).post(base).set(auth).field('title', 'T').attach('file', Buffer.from('x'), 'x.txt');
    const id = created.body.data.id;

    // Percorso alterato direttamente nel DB: il nome non ha il formato generato dal backend
    await prisma.attachment.update({ where: { id }, data: { storedPath: secret } });
    const tampered = await request(app).get(`${base}/${id}/content`).set(auth);
    expect(tampered.status).toBe(404);
    expect(tampered.body.error.code).toBe('FILE_UNAVAILABLE');
    expect(await resolveStoredFile(secret)).toBeNull();

    // Allegato di un altro progetto e identificativi non numerici
    const other = await prisma.project.create({ data: { name: 'Altro' } });
    expect((await request(app).get(`/api/v1/projects/${other.id}/attachments/${id}/content`).set(auth)).status).toBe(404);
    expect((await request(app).get(`${base}/..%2f..%2fetc/content`).set(auth)).status).toBe(400);
    expect((await request(app).get(`/api/v1/projects/${project.id}/attachments/${id}/content/../../x`).set(auth)).status).toBeGreaterThanOrEqual(400);

    const link = await request(app).post(base).set(auth).send({ title: 'Solo link', file_url: 'https://example.com/a.pdf' });
    const noFile = await request(app).get(`${base}/${link.body.data.id}/content`).set(auth);
    expect(noFile.status).toBe(404);
    expect(noFile.body.error.code).toBe('NO_STORED_FILE');

    const second = await request(app).post(base).set(auth).field('title', 'T2').attach('file', Buffer.from('x'), 'y.txt');
    rmSync(second.body.data.file_url);
    const gone = await request(app).get(`${base}/${second.body.data.id}/content`).set(auth);
    expect(gone.status).toBe(404);
    expect(gone.body.error.code).toBe('FILE_UNAVAILABLE');
  });
});

describe('updating and deleting stored attachments', () => {
  it('cannot be redirected: stored_path is not an input and unchanged file_url keeps the file', async () => {
    const { auth, base } = await setup();
    const created = await request(app).post(base).set(auth).field('title', 'T').attach('file', Buffer.from('uno'), 'a.txt');
    const { id, file_url: storedUrl } = created.body.data;
    const tamper = await request(app).put(`${base}/${id}`).set(auth).send({ stored_path: 'C:\\Windows\\win.ini' });
    expect(tamper.status).toBe(400);
    const tamperSize = await request(app).put(`${base}/${id}`).set(auth).send({ size_bytes: 1, download_url: '/x' });
    expect(tamperSize.status).toBe(400);

    const same = await request(app).put(`${base}/${id}`).set(auth).send({ title: 'Nuovo titolo', file_url: storedUrl });
    expect(same.status).toBe(200);
    expect(same.body.data).toMatchObject({ title: 'Nuovo titolo', stored: true, file_url: storedUrl });
    expect(storedFiles()).toHaveLength(1);
  });

  it('replaces the file on a new upload and removes the previous one', async () => {
    const { auth, base } = await setup();
    const created = await request(app).post(base).set(auth).field('title', 'T').attach('file', Buffer.from('uno'), 'a.txt');
    const old = created.body.data.file_url;
    const replaced = await request(app).put(`${base}/${created.body.data.id}`).set(auth).attach('file', Buffer.from('due!'), 'b.txt');
    expect(replaced.status).toBe(200);
    expect(replaced.body.data).toMatchObject({ stored: true, size_bytes: 4, file_name: 'b.txt', title: 'T' });
    expect(existsSync(old)).toBe(false);
    expect(readFileSync(replaced.body.data.file_url, 'utf8')).toBe('due!');
    expect(storedFiles()).toHaveLength(1);
  });

  it('turns a stored attachment into a plain link (or clears it) and deletes the file', async () => {
    const { auth, base } = await setup();
    const first = await request(app).post(base).set(auth).field('title', 'T').attach('file', Buffer.from('uno'), 'a.txt');
    const toLink = await request(app).put(`${base}/${first.body.data.id}`).set(auth).send({ file_url: 'https://example.com/doc.pdf' });
    expect(toLink.body.data).toMatchObject({ stored: false, file_url: 'https://example.com/doc.pdf', size_bytes: null, download_url: null });
    expect(storedFiles()).toEqual([]);

    const second = await request(app).post(base).set(auth).field('title', 'T2').attach('file', Buffer.from('uno'), 'a.txt');
    const cleared = await request(app).put(`${base}/${second.body.data.id}`).set(auth).send({ file_url: null });
    expect(cleared.body.data).toMatchObject({ stored: false, file_url: null });
    expect(storedFiles()).toEqual([]);
  });

  it('deleting an attachment, a task or a project removes the stored files', async () => {
    const { auth, base, project, task } = await setup();
    const upload = (title: string, taskId?: number) => {
      const req = request(app).post(base).set(auth).field('title', title);
      if (taskId) req.field('task_id', String(taskId));
      return req.attach('file', Buffer.from(title), `${title}.txt`);
    };
    const a = await upload('a');
    await upload('b', task.id);
    await upload('c');
    expect(storedFiles()).toHaveLength(3);

    expect((await request(app).delete(`${base}/${a.body.data.id}`).set(auth)).status).toBe(200);
    expect(storedFiles()).toHaveLength(2);

    expect((await request(app).delete(`/api/v1/tasks/${task.id}`).set(auth)).status).toBe(200);
    expect(storedFiles()).toHaveLength(1);

    expect((await request(app).delete(`/api/v1/projects/${project.id}`).set(auth)).status).toBe(200);
    expect(storedFiles()).toEqual([]);
  });

  it('does not accept uploads on a closed project and cleans up', async () => {
    const { auth, base, project } = await setup();
    const created = await request(app).post(base).set(auth).field('title', 'T').attach('file', Buffer.from('uno'), 'a.txt');
    await prisma.project.update({ where: { id: project.id }, data: { status: 'closed' } });
    const post = await request(app).post(base).set(auth).field('title', 'T2').attach('file', Buffer.from('due'), 'b.txt');
    expect(post.status).toBe(409);
    expect(post.body.error.code).toBe('PROJECT_CLOSED');
    const put = await request(app).put(`${base}/${created.body.data.id}`).set(auth).attach('file', Buffer.from('tre'), 'c.txt');
    expect(put.status).toBe(409);
    expect((await request(app).delete(`${base}/${created.body.data.id}`).set(auth)).status).toBe(409);
    expect(storedFiles()).toHaveLength(1);
    // Il download resta possibile
    expect((await request(app).get(`${base}/${created.body.data.id}/content`).set(auth)).status).toBe(200);
  });
});

describe('copy mode for typed local paths', () => {
  it('copies a file inside an allowed source folder and points the attachment at the copy', async () => {
    const { auth, base } = await setup();
    await enableCopy(auth);
    const source = path.join(sourceDir, 'documento.txt');
    writeFileSync(source, 'originale');

    const created = await request(app).post(base).set(auth).send({ title: 'Doc', file_url: source });
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({ stored: true, size_bytes: 9, file_name: 'documento.txt' });
    expect(created.body.data.file_url).not.toBe(source);
    expect(path.dirname(created.body.data.file_url)).toBe(storageDir);
    expect(readFileSync(created.body.data.file_url, 'utf8')).toBe('originale');
    expect(readFileSync(source, 'utf8')).toBe('originale');

    const viaUrl = await request(app).post(base).set(auth).send({ title: 'Doc2', file_url: pathToFileURL(source).href });
    expect(viaUrl.body.data.stored).toBe(true);

    // In modifica: percorso nuovo = nuova copia; la vecchia copia è eliminata
    const other = path.join(sourceDir, 'altro.txt');
    writeFileSync(other, 'secondo');
    const edited = await request(app).put(`${base}/${created.body.data.id}`).set(auth).send({ file_url: other });
    expect(edited.body.data).toMatchObject({ stored: true, size_bytes: 7, file_name: 'documento.txt' });
    expect(existsSync(created.body.data.file_url)).toBe(false);
    expect(storedFiles()).toHaveLength(2);
  });

  it('keeps a link for http(s) URLs, paths outside the allowed folders, relative paths and path tricks', async () => {
    const { auth, base } = await setup();
    await enableCopy(auth);
    const outside = path.join(outsideDir, 'esterno.txt');
    writeFileSync(outside, 'fuori');
    const trick = path.join(sourceDir, '..', 'outside', 'esterno.txt');
    const sibling = `${sourceDir}-sibling`;
    mkdirSync(sibling, { recursive: true });
    writeFileSync(path.join(sibling, 's.txt'), 's');

    for (const url of ['https://example.com/a.pdf', outside, trick, path.join(sibling, 's.txt'), 'cartella\\relativo.txt', '\\\\server\\share\\x.pdf']) {
      const res = await request(app).post(base).set(auth).send({ title: 'Link', file_url: url });
      expect(res.status).toBe(201);
      expect(res.body.data).toMatchObject({ stored: false, file_url: url });
    }
    expect(storedFiles()).toEqual([]);
  });

  it('does nothing in link mode or with no allowed source folder', async () => {
    const { auth, base } = await setup();
    const source = path.join(sourceDir, 'documento.txt');
    writeFileSync(source, 'originale');
    const linkMode = await request(app).post(base).set(auth).send({ title: 'Doc', file_url: source });
    expect(linkMode.body.data).toMatchObject({ stored: false, file_url: source });

    expect((await putSetting(auth, 'attachments_mode', 'copy')).status).toBe(200);
    const noRoots = await request(app).post(base).set(auth).send({ title: 'Doc', file_url: source });
    expect(noRoots.body.data).toMatchObject({ stored: false, file_url: source });
    expect(storedFiles()).toEqual([]);
  });

  it('rejects missing, non-regular or oversized files inside an allowed folder', async () => {
    const { auth, base } = await setup();
    await enableCopy(auth);
    mkdirSync(path.join(sourceDir, 'cartella'));
    const missing = await request(app).post(base).set(auth).send({ title: 'X', file_url: path.join(sourceDir, 'manca.txt') });
    expect(missing.status).toBe(422);
    expect(missing.body.error.code).toBe('ATTACHMENT_SOURCE_UNAVAILABLE');
    const directory = await request(app).post(base).set(auth).send({ title: 'X', file_url: path.join(sourceDir, 'cartella') });
    expect(directory.body.error.code).toBe('ATTACHMENT_SOURCE_UNAVAILABLE');

    writeFileSync(path.join(sourceDir, 'grande.bin'), Buffer.alloc(5000, 1));
    const big = await request(smallApp).post(base).set(auth).send({ title: 'X', file_url: path.join(sourceDir, 'grande.bin') });
    expect(big.status).toBe(422);
    expect(big.body.error.code).toBe('ATTACHMENT_TOO_LARGE');
    expect(storedFiles()).toEqual([]);
    expect(await prisma.attachment.count()).toBe(0);
  });

  it('never copies through a symlink that escapes the allowed folder, nor files of the storage folder', async (context) => {
    const { auth, base } = await setup();
    await enableCopy(auth);
    const secret = path.join(outsideDir, 'secret.txt');
    writeFileSync(secret, 'segreto');
    const link = path.join(sourceDir, 'scorciatoia.txt');
    try {
      symlinkSync(secret, link, 'file');
    } catch {
      context.skip();
      return;
    }
    const escaped = await request(app).post(base).set(auth).send({ title: 'X', file_url: link });
    expect(escaped.status).toBe(422);
    expect(escaped.body.error.code).toBe('ATTACHMENT_SOURCE_UNAVAILABLE');
    expect(storedFiles()).toEqual([]);

    // Un file già conservato non si può "ricopiare" digitando il suo percorso: resta un collegamento
    const uploaded = await request(app).post(base).set(auth).field('title', 'U').attach('file', Buffer.from('x'), 'u.txt');
    const again = await request(app).post(base).set(auth).send({ title: 'V', file_url: uploaded.body.data.file_url });
    expect(again.body.data.stored).toBe(false);
    expect(storedFiles()).toHaveLength(1);
  });
});

describe('attachment settings API', () => {
  it('lets only users with the settings permission read or change them', async () => {
    const { auth } = await setup();
    const resource = await loginAs(app, 'resource');
    for (const key of ['attachments_mode', 'attachments_storage_dir', 'attachments_source_roots']) {
      expect((await request(app).get(`/api/v1/settings/${key}`)).status).toBe(401);
      expect((await request(app).get(`/api/v1/settings/${key}`).set(resource.auth)).status).toBe(403);
      expect((await request(app).put(`/api/v1/settings/${key}`).set(resource.auth).send({ value: 'copy' })).status).toBe(403);
    }
    const defaults = await Promise.all(
      ['attachments_mode', 'attachments_storage_dir', 'attachments_source_roots'].map((key) =>
        request(app).get(`/api/v1/settings/${key}`).set(auth),
      ),
    );
    expect(defaults.map((res) => res.body.data.value)).toEqual(['link', storageDir, []]);
    expect(defaults.every((res) => res.body.data.is_default === true)).toBe(true);
  });

  it('validates and stores the mode, the storage folder and the source folders', async () => {
    const { auth } = await setup();
    expect((await putSetting(auth, 'attachments_mode', 'sync')).status).toBe(400);
    expect((await putSetting(auth, 'attachments_mode', 'copy')).body.data).toMatchObject({ value: 'copy', is_default: false });

    const relative = await putSetting(auth, 'attachments_storage_dir', 'relativo/cartella');
    expect(relative.status).toBe(422);
    expect(relative.body.error.code).toBe('INVALID_STORAGE_DIR');
    const custom = path.join(root, 'custom-storage');
    const saved = await putSetting(auth, 'attachments_storage_dir', custom);
    expect(saved.body.data).toMatchObject({ value: custom, is_default: false });
    expect(existsSync(custom)).toBe(true);
    expect((await putSetting(auth, 'attachments_storage_dir', '')).body.data).toMatchObject({ value: storageDir, is_default: true });

    const notFound = await putSetting(auth, 'attachments_source_roots', [path.join(root, 'non-esiste')]);
    expect(notFound.body.error.code).toBe('SOURCE_ROOT_NOT_FOUND');
    expect((await putSetting(auth, 'attachments_source_roots', ['relativo'])).body.error.code).toBe('INVALID_SOURCE_ROOT');
    expect((await putSetting(auth, 'attachments_source_roots', [path.parse(root).root])).body.error.code).toBe('SOURCE_ROOT_TOO_BROAD');
    expect((await putSetting(auth, 'attachments_source_roots', [storageDir])).body.error.code).toBe('SOURCE_ROOT_OVERLAPS_STORAGE');
    expect((await putSetting(auth, 'attachments_source_roots', [root])).body.error.code).toBe('SOURCE_ROOT_OVERLAPS_STORAGE');
    expect((await putSetting(auth, 'attachments_source_roots', 'x')).status).toBe(400);

    const roots = await putSetting(auth, 'attachments_source_roots', [sourceDir, `${sourceDir}${path.sep}`, '  ', outsideDir]);
    expect(roots.body.data.value).toEqual([sourceDir, outsideDir]);
    // Una cartella dedicata che contiene una radice sorgente non è ammessa
    expect((await putSetting(auth, 'attachments_storage_dir', root)).body.error.code).toBe('SOURCE_ROOT_OVERLAPS_STORAGE');
    expect((await putSetting(auth, 'attachments_source_roots', [])).body.data).toMatchObject({ value: [], is_default: true });
  });

  it('uses the configured storage folder for new uploads', async () => {
    const { auth, base } = await setup();
    const custom = path.join(root, 'custom-storage');
    await putSetting(auth, 'attachments_storage_dir', custom);
    const res = await request(app).post(base).set(auth).field('title', 'T').attach('file', Buffer.from('x'), 'x.txt');
    expect(path.dirname(res.body.data.file_url)).toBe(custom);
    expect(storedFiles()).toEqual([]);
    // Cambiando cartella i file già conservati restano scaricabili dalla posizione originale
    await putSetting(auth, 'attachments_storage_dir', '');
    expect((await request(app).get(`${base}/${res.body.data.id}/content`).set(auth)).status).toBe(200);
  });

  it('exposes what will happen to the attachment dialog without leaking the folder to non-admins', async () => {
    const { auth } = await setup();
    const asAdmin = await request(app).get('/api/v1/attachments/config').set(auth);
    expect(asAdmin.body.data).toEqual({ mode: 'link', copy_enabled: false, max_mb: 25, storage_dir: storageDir });

    await enableCopy(auth);
    await prisma.rolePermission.upsert({
      where: { role_resourceKey: { role: 'resource', resourceKey: 'attachments' } },
      create: { role: 'resource', resourceKey: 'attachments', canRead: true },
      update: { canRead: true },
    });
    const resource = await loginAs(app, 'resource');
    const asResource = await request(app).get('/api/v1/attachments/config').set(resource.auth);
    expect(asResource.body.data).toEqual({ mode: 'copy', copy_enabled: true, max_mb: 25, storage_dir: null });
  });
});

describe('JSON export and import', () => {
  it('leaves stored files and server paths out of the dump and imports them as metadata only', async () => {
    const { auth, base } = await setup();
    await request(app).post(base).set(auth).field('title', 'Caricato').field('notes', 'n').attach('file', Buffer.from('x'), 'x.txt');
    await request(app).post(base).set(auth).send({ title: 'Link', file_url: 'https://example.com/a.pdf' });

    const dump = (await request(app).get('/api/v1/export').set(auth)).body.data;
    const attachments = dump.projects[0].attachments as { title: string; file_url: string | null; file_stored: boolean }[];
    expect(JSON.stringify(dump)).not.toContain(storageDir.replace(/\\/g, '\\\\'));
    expect(attachments.find((a) => a.title === 'Caricato')).toMatchObject({ file_url: null, file_stored: true });
    expect(attachments.find((a) => a.title === 'Link')).toMatchObject({ file_url: 'https://example.com/a.pdf', file_stored: false });

    dump.projects[0].code = 'IMPORTATO';
    const imported = await request(app).post('/api/v1/import').set(auth).send(dump);
    expect(imported.status).toBe(201);
    const rows = await prisma.attachment.findMany({ where: { title: 'Caricato' }, orderBy: { id: 'asc' } });
    expect(rows).toHaveLength(2);
    expect(rows[1]).toMatchObject({ storedPath: null, fileUrl: null, sizeBytes: null, notes: 'n' });
    const download = await request(app).get(`/api/v1/projects/${rows[1].projectId}/attachments/${rows[1].id}/content`).set(auth);
    expect(download.status).toBe(404);
    expect(download.body.error.code).toBe('NO_STORED_FILE');
  });
});
