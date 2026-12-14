import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { ADMIN, adminApi, login, SCREENSHOTS } from './helpers.ts';

// Feedback utente (batch 3, item 06): selettore file e impostazioni applicazione per gli allegati. Il file scelto con
// il selettore è caricato nella cartella dedicata del server; in modalità "copy" un percorso digitato dentro una
// cartella consentita è copiato. Le impostazioni sono riportate ai valori predefiniti alla fine.
const tmpDir = path.resolve(process.cwd(), 'e2e', '.tmp', 'attachments');
const sourceDir = path.join(tmpDir, 'source');

test.beforeAll(() => {
  rmSync(tmpDir, { recursive: true, force: true });
  mkdirSync(sourceDir, { recursive: true });
  writeFileSync(path.join(sourceDir, 'relazione.txt'), 'contenuto copiato dal server');
  writeFileSync(path.join(tmpDir, 'fuori.txt'), 'file fuori dalle cartelle consentite');
});

test.afterAll(async ({ request }) => {
  const call = await adminApi(request);
  await call('PUT', '/settings/attachments_mode', { value: 'link' });
  await call('PUT', '/settings/attachments_source_roots', { value: [] });
  rmSync(tmpDir, { recursive: true, force: true });
});

test.beforeEach(async ({ page }) => {
  await login(page, ADMIN.email, ADMIN.password);
});

test('pick a file from the filesystem: it is stored by the server and can be downloaded', async ({ page, request }) => {
  const call = await adminApi(request);
  const project = await call<{ id: number }>('POST', '/projects', { name: 'Progetto Allegati E2E' });
  await page.goto(`/projects/${project.id}/attachments`);
  await page.getByTestId('attachment-new').click();
  const dialog = page.getByRole('dialog', { name: 'New attachment' });
  await expect(dialog.getByTestId('attachment-chosen')).toHaveText('No file chosen');

  // Percorso digitato in modalità "link": solo collegamento
  await dialog.getByTestId('attachment-url').fill('\\\\server\\docs\\a.pdf');
  await expect(dialog.getByTestId('attachment-outcome')).toContainText('Only the link or path will be saved');

  const content = 'Contenuto del documento: è tutto à posto';
  await dialog.getByTestId('attachment-file').setInputFiles({ name: 'Relazione città.txt', mimeType: 'text/plain', buffer: Buffer.from(content) });
  await expect(dialog.getByTestId('attachment-chosen')).toContainText('Relazione città.txt');
  await expect(dialog.getByTestId('attachment-url')).toBeDisabled();
  await expect(dialog.getByTestId('attachment-outcome')).toContainText('uploaded and kept by the server');
  await dialog.getByLabel('Title').fill('Relazione tecnica');
  await page.screenshot({ path: `${SCREENSHOTS}/b3-attachment-dialog.png` });
  await dialog.getByRole('button', { name: 'Save' }).click();

  const row = page.locator('tr', { hasText: 'Relazione tecnica' });
  await expect(row).toContainText('File kept on the server');
  await expect(row).toContainText('Relazione città.txt');
  const [download] = await Promise.all([page.waitForEvent('download'), row.getByTestId('attachment-download').click()]);
  expect(download.suggestedFilename()).toBe('Relazione città.txt');
  expect(readFileSync((await download.path()) as string, 'utf8')).toBe(content);
  await page.screenshot({ path: `${SCREENSHOTS}/b3-attachment-list.png` });

  // Sostituzione con un altro file e poi con un collegamento: il file conservato precedente viene eliminato
  await row.getByRole('button', { name: /^Edit/ }).click();
  const edit = page.getByRole('dialog', { name: 'Edit attachment' });
  await expect(edit.getByTestId('attachment-stored-hint')).toBeVisible();
  await edit.getByTestId('attachment-file').setInputFiles({ name: 'nuova.txt', mimeType: 'text/plain', buffer: Buffer.from('versione 2') });
  await edit.getByRole('button', { name: 'Save' }).click();
  await expect(edit).toBeHidden();
  const list = await call<{ id: number; stored: boolean; size_bytes: number; download_url: string }[]>('GET', `/projects/${project.id}/attachments`);
  expect(list).toHaveLength(1);
  expect(list[0]).toMatchObject({ stored: true, size_bytes: 'versione 2'.length });

  await row.getByRole('button', { name: /^Edit/ }).click();
  const toLink = page.getByRole('dialog', { name: 'Edit attachment' });
  await toLink.getByTestId('attachment-url').fill('https://example.com/doc.pdf');
  await toLink.getByRole('button', { name: 'Save' }).click();
  await expect(row.getByRole('link', { name: 'https://example.com/doc.pdf' })).toBeVisible();
  await expect(row.getByTestId('attachment-download')).toHaveCount(0);
  const gone = await request.get(`/api/v1${list[0].download_url}`, { headers: { Authorization: `Bearer ${await tokenOf(request)}` } });
  expect(gone.status()).toBe(404);
});

test('admin settings: copy mode with an allowed folder copies the typed path into the dedicated folder', async ({ page, request }) => {
  await page.goto('/admin/settings');
  await expect(page.getByRole('heading', { name: 'Application settings' })).toBeVisible();
  const form = page.getByTestId('attachment-settings');
  await expect(form.getByTestId('attachments-mode-link')).toBeChecked();
  await form.getByTestId('attachments-mode-copy').check();
  await expect(form.getByTestId('attachments-roots-empty')).toBeVisible();

  // Una cartella inesistente è rifiutata con un messaggio chiaro
  await form.getByTestId('attachments-roots').fill(path.join(tmpDir, 'non-esiste'));
  await form.getByTestId('attachment-settings-save').click();
  await expect(page.getByTestId('attachment-settings-error')).toContainText('One of the allowed folders does not exist');

  await form.getByTestId('attachments-roots').fill(sourceDir);
  await form.getByTestId('attachment-settings-save').click();
  await expect(page.getByText('Attachment settings saved.').first()).toBeVisible();
  await page.screenshot({ path: `${SCREENSHOTS}/b3-admin-settings.png` });
  await page.reload();
  await expect(page.getByTestId('attachments-mode-copy')).toBeChecked();
  await expect(page.getByTestId('attachments-roots')).toHaveValue(sourceDir);

  const call = await adminApi(request);
  const project = await call<{ id: number }>('POST', '/projects', { name: 'Progetto Copia E2E' });
  await page.goto(`/projects/${project.id}/attachments`);
  await page.getByTestId('attachment-new').click();
  const dialog = page.getByRole('dialog', { name: 'New attachment' });
  await dialog.getByLabel('Title').fill('Copiato');
  await dialog.getByTestId('attachment-url').fill(path.join(sourceDir, 'relazione.txt'));
  await expect(dialog.getByTestId('attachment-outcome')).toContainText('the file will be copied into');
  await dialog.getByRole('button', { name: 'Save' }).click();
  const copied = page.locator('tr', { hasText: 'Copiato' });
  await expect(copied).toContainText('File kept on the server');
  const [download] = await Promise.all([page.waitForEvent('download'), copied.getByTestId('attachment-download').click()]);
  expect(readFileSync((await download.path()) as string, 'utf8')).toBe('contenuto copiato dal server');

  // Fuori dalle cartelle consentite e URL web: restano semplici collegamenti
  await page.getByTestId('attachment-new').click();
  const outside = page.getByRole('dialog', { name: 'New attachment' });
  await outside.getByLabel('Title').fill('Esterno');
  await outside.getByTestId('attachment-url').fill(path.join(tmpDir, 'fuori.txt'));
  await outside.getByRole('button', { name: 'Save' }).click();
  const linkRow = page.locator('tr', { hasText: 'Esterno' });
  await expect(linkRow.locator('code')).toContainText('fuori.txt');
  await expect(linkRow.getByTestId('attachment-download')).toHaveCount(0);
});

async function tokenOf(request: Parameters<typeof adminApi>[0]): Promise<string> {
  const res = await request.post('/api/v1/auth/login', { data: ADMIN });
  return (await res.json()).data.access_token as string;
}
