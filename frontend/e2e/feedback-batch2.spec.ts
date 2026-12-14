import { expect, test, type Page } from '@playwright/test';
import { ADMIN, adminApi, createResource, login, SCREENSHOTS } from './helpers.ts';

// Feedback utente (batch 2): provincia e coordinate degli indirizzi, email della risorsa, codice progetto univoco e
// codice cliente, date del progetto calcolate, risorse coinvolte, copia progetto, ordinamento elenco, Gantt senza
// progetti eliminati. I progetti con codice creati qui sono rimossi dall'ultimo test (l'import JSON di subprojects.spec
// rifiuterebbe codici già in uso). I test sono indipendenti: un fallimento non salta il cleanup.
test.beforeEach(async ({ page }) => {
  await login(page, ADMIN.email, ADMIN.password);
});

type Call = Awaited<ReturnType<typeof adminApi>>;
type Project = { id: number };

const createProject = (call: Call, body: Record<string, unknown>) => call<Project>('POST', '/projects', body);

/** Stub di appunti e window.open per leggere il mailto prodotto dall'app. */
async function stubMail(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { __opened: string[] };
    w.__opened = [];
    window.open = ((url: string) => {
      w.__opened.push(String(url));
      return null;
    }) as typeof window.open;
    Object.defineProperty(navigator.clipboard, 'write', { configurable: true, value: async () => undefined });
  });
}
const opened = (page: Page) => page.evaluate(() => (window as unknown as { __opened: string[] }).__opened);

test('client address: province and decimal coordinates (comma accepted, ranges validated)', async ({ page, request }) => {
  const call = await adminApi(request);
  const client = await call<{ id: number }>('POST', '/clients', { name: 'Cliente Indirizzi E2E' });
  await page.goto(`/clients/${client.id}`);
  await page.getByRole('button', { name: 'New address' }).click();
  const dialog = page.getByRole('dialog', { name: 'New address' });
  await dialog.getByLabel('Address', { exact: true }).fill('Via Roma 1');
  await dialog.getByLabel('City').fill('Milano');
  await dialog.getByLabel('Postal code').fill('20100');
  await dialog.getByLabel('Province').fill('MI');
  await dialog.getByLabel('Latitude').fill('95');
  await expect(dialog).toContainText('Invalid latitude');
  await expect(dialog.getByRole('button', { name: 'Save' })).toBeDisabled();
  await dialog.getByLabel('Latitude').fill('45,4642');
  await dialog.getByLabel('Longitude').fill('9.19');
  await expect(dialog).toContainText('required to show the address on the map');
  await page.screenshot({ path: `${SCREENSHOTS}/b2-address-dialog.png` });
  await dialog.getByRole('button', { name: 'Save' }).click();

  const item = page.locator('.simple-list li', { hasText: 'Via Roma 1' });
  await expect(item).toContainText('Via Roma 1, 20100 Milano (MI)');
  await expect(item).toContainText('Coordinates: 45.4642, 9.19');
  const saved = await call<{ province: string; lat: number; lng: number }[]>('GET', `/clients/${client.id}/addresses`);
  expect(saved[0]).toMatchObject({ province: 'MI', lat: 45.4642, lng: 9.19 });

  // Senza coordinate l'indirizzo lo segnala
  await page.getByRole('button', { name: 'New address' }).click();
  const second = page.getByRole('dialog', { name: 'New address' });
  await second.getByLabel('Address', { exact: true }).fill('Via Senza Mappa 2');
  await second.getByRole('button', { name: 'Save' }).click();
  await expect(page.locator('.simple-list li', { hasText: 'Via Senza Mappa 2' })).toContainText('No coordinates');
});

test('resource email: editable, shown, used as the recipient of "Prepare email"', async ({ page, request }) => {
  const resource = await createResource(request, 'Elena', 'Destinataria');
  await page.goto(`/resources/${resource.id}`);
  await expect(page.getByTestId('resource-email')).toHaveText('—');
  await stubMail(page);
  await page.getByTestId('report-email').click();
  await expect(page.getByTestId('report-email-note')).toContainText('No recipients');

  await page.getByRole('button', { name: 'Edit' }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Edit resource' });
  await dialog.getByLabel('Email', { exact: true }).fill('Elena.Destinataria@Example.com');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByTestId('resource-email')).toHaveText('elena.destinataria@example.com');

  await page.getByTestId('report-email').click();
  await expect.poll(async () => (await opened(page)).length).toBe(2);
  expect((await opened(page))[1]).toMatch(/^mailto:elena\.destinataria@example\.com\?subject=/);
  await page.screenshot({ path: `${SCREENSHOTS}/b2-resource-email.png` });
});

test('project form: unique code with inline error, client code, no start/end date inputs', async ({ page }) => {
  await page.goto('/projects');
  await page.getByRole('button', { name: 'New project' }).click();
  const dialog = page.getByRole('dialog', { name: 'New project' });
  await expect(dialog.getByLabel('Start date')).toHaveCount(0);
  await expect(dialog.getByLabel('End date')).toHaveCount(0);
  await dialog.getByLabel('Name', { exact: true }).fill('Progetto Alfa E2E');
  await dialog.getByLabel('Code', { exact: true }).fill('E2E-100');
  await dialog.getByLabel('Client code').fill('CL-9');
  await dialog.getByRole('button', { name: 'Create' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('E2E-100');
  await expect(page.getByTestId('project-client-code')).toContainText('CL-9');
  await expect(page.getByTestId('project-period')).toHaveText('— → —');

  // Stesso codice (maiuscole e spazi non contano): errore accanto al campo, la finestra resta aperta
  await page.goto('/projects');
  await page.getByRole('button', { name: 'New project' }).click();
  const second = page.getByRole('dialog', { name: 'New project' });
  await second.getByLabel('Name', { exact: true }).fill('Progetto Beta E2E');
  await second.getByLabel('Code', { exact: true }).fill(' e2e-100 ');
  await second.getByRole('button', { name: 'Create' }).click();
  await expect(second).toContainText('already used by another project');
  await expect(second.getByLabel('Code', { exact: true })).toHaveAttribute('aria-invalid', 'true');
  await page.screenshot({ path: `${SCREENSHOTS}/b2-duplicate-code.png` });
  await second.getByLabel('Code', { exact: true }).fill('E2E-101');
  await second.getByRole('button', { name: 'Create' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('E2E-101');

  // Il codice cliente si trova anche con la ricerca dell'elenco
  await page.goto('/projects');
  await page.getByRole('searchbox').fill('CL-9');
  await expect(page.getByTestId('project-row')).toHaveCount(1);
  await expect(page.getByTestId('project-row')).toContainText('Progetto Alfa E2E');
});

test('project dates come from tasks and milestones; contributing resources are listed', async ({ page, request }) => {
  const call = await adminApi(request);
  const project = await createProject(call, { name: 'Progetto Date E2E', code: 'E2E-200' });
  await call('POST', `/projects/${project.id}/milestones`, { name: 'Consegna', date: '2027-09-30' });
  const cabling = await call<{ id: number }>('POST', `/projects/${project.id}/tasks`, {
    name: 'Cablaggio E2E',
    planned_hours: 40,
    start_date: '2027-09-06',
    due_date: '2027-09-10',
  });
  await call('POST', `/projects/${project.id}/tasks`, { name: 'Task senza date', planned_hours: 4 });
  const rita = await createResource(request, 'Rita', 'Contributrice');
  const sergio = await createResource(request, 'Sergio', 'SoloSlot');
  await call('POST', `/tasks/${cabling.id}/slots`, { resource_id: rita.id, start_date: '2027-09-06', end_date: '2027-09-07', allocated_hours: 16 });
  await call('POST', `/tasks/${cabling.id}/slots`, { resource_id: sergio.id, start_date: '2027-09-08', end_date: '2027-09-08', allocated_hours: 8 });
  await call('POST', `/tasks/${cabling.id}/time-logs`, { resource_id: rita.id, date: '2027-09-06', hours: 6 });

  await page.goto(`/projects/${project.id}`);
  await expect(page.getByTestId('project-period')).toContainText(/6 Sep\w* 2027/);
  await expect(page.getByTestId('project-period')).toContainText(/30 Sep\w* 2027/);

  const panel = page.getByTestId('project-resources-panel');
  const ritaRow = panel.getByTestId(`project-resource-${rita.id}`);
  await expect(ritaRow).toContainText('Rita Contributrice');
  await expect(ritaRow).toContainText('6 h');
  await expect(ritaRow).toContainText('16 h');
  await expect(ritaRow.getByRole('link', { name: 'Cablaggio E2E' })).toBeVisible();
  const sergioRow = panel.getByTestId(`project-resource-${sergio.id}`);
  await expect(sergioRow).toContainText('0 h');
  await expect(sergioRow).toContainText('8 h');
  await page.screenshot({ path: `${SCREENSHOTS}/b2-project-resources.png`, fullPage: true });

  await page.getByRole('button', { name: 'Edit', exact: true }).first().click();
  await expect(page.getByRole('dialog', { name: 'Edit project' }).getByLabel('Start date')).toHaveCount(0);
});

test('copies a project (dialog): unique code, hours reset, optional slots', async ({ page, request }) => {
  const call = await adminApi(request);
  const project = await createProject(call, { name: 'Progetto Gemello', code: 'E2E-300' });
  const task = await call<{ id: number }>('POST', `/projects/${project.id}/tasks`, { name: 'Task gemello', planned_hours: 20, due_date: '2027-10-15' });
  const resource = await createResource(request, 'Gina', 'Gemella');
  await call('POST', `/tasks/${task.id}/slots`, { resource_id: resource.id, start_date: '2027-10-11', end_date: '2027-10-12', allocated_hours: 16 });
  await call('POST', `/tasks/${task.id}/time-logs`, { resource_id: resource.id, date: '2027-10-11', hours: 5 });

  await page.goto(`/projects/${project.id}`);
  await page.getByTestId('project-copy').click();
  const dialog = page.getByRole('dialog', { name: 'Copy project Progetto Gemello' });
  await expect(dialog.getByTestId('copy-name')).toHaveValue('Progetto Gemello (copy)');
  await dialog.getByTestId('copy-code').fill('e2e-300');
  await dialog.getByTestId('copy-confirm').click();
  await expect(dialog).toContainText('already used by another project');

  await dialog.getByTestId('copy-code').fill('E2E-301');
  await dialog.getByTestId('copy-client-code').fill('GEM-2');
  await dialog.getByLabel('Also copy the assignments (slots)').check();
  await page.screenshot({ path: `${SCREENSHOTS}/b2-copy-dialog.png` });
  await dialog.getByTestId('copy-confirm').click();

  await expect(page.getByRole('heading', { level: 1 })).toContainText('E2E-301');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Progetto Gemello (copy)');
  await expect(page.getByTestId('project-client-code')).toContainText('GEM-2');
  await expect(page.getByTestId('project-planned-hours')).toHaveText('20 h');
  const copyId = Number(new URL(page.url()).pathname.split('/')[2]);
  const copiedTasks = await call<{ name: string; logged_hours: number; allocated_hours: number; status: string }[]>('GET', `/projects/${copyId}/tasks`);
  expect(copiedTasks).toEqual([expect.objectContaining({ name: 'Task gemello', logged_hours: 0, allocated_hours: 16, status: 'open' })]);
  // i consuntivi non si copiano: la risorsa compare con 0 h consuntivate e 16 h assegnate
  const copiedResources = await call<{ logged_hours: number; allocated_hours: number }[]>('GET', `/projects/${copyId}/resources`);
  expect(copiedResources).toEqual([expect.objectContaining({ logged_hours: 0, allocated_hours: 16 })]);

  // Copia dall'elenco, senza slot (default): nessuna assegnazione
  await page.goto('/projects');
  await page.getByRole('searchbox').fill('E2E-300');
  await page.getByTestId('project-row-copy').click();
  const second = page.getByRole('dialog', { name: /Copy project/ });
  await second.getByTestId('copy-code').fill('E2E-302');
  await second.getByTestId('copy-confirm').click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('E2E-302');
  const secondId = Number(new URL(page.url()).pathname.split('/')[2]);
  expect(await call<unknown[]>('GET', `/projects/${secondId}/resources`)).toEqual([]);
});

test('project list: default sort by code (natural), alternatives, direction and persistence', async ({ page, request }) => {
  const call = await adminApi(request);
  await createProject(call, { name: 'Zeta Ordine', code: 'E2E-S-1' });
  await createProject(call, { name: 'Mid Ordine', code: 'E2E-S-2' });
  await createProject(call, { name: 'Alfa Ordine', code: 'E2E-S-10' });
  await createProject(call, { name: 'Senza codice Ordine' });

  await page.goto('/projects');
  await page.getByRole('searchbox').fill('Ordine');
  const rows = page.getByTestId('project-row');
  await expect(rows).toHaveCount(4);
  const names = async () => (await rows.allTextContents()).map((text) => /(Zeta|Mid|Alfa|Senza codice) Ordine/.exec(text)![0]);
  // Codice in ordine naturale (S-1, S-2, S-10), senza codice in fondo
  expect(await names()).toEqual(['Zeta Ordine', 'Mid Ordine', 'Alfa Ordine', 'Senza codice Ordine']);
  await expect(page.getByTestId('project-sort-key')).toHaveValue('code');
  await page.screenshot({ path: `${SCREENSHOTS}/b2-project-sort.png` });

  await page.getByTestId('project-sort-key').selectOption('name');
  expect(await names()).toEqual(['Alfa Ordine', 'Mid Ordine', 'Senza codice Ordine', 'Zeta Ordine']);
  await page.getByTestId('project-sort-dir').click();
  await expect(page.getByTestId('project-sort-dir')).toHaveAttribute('data-dir', 'desc');
  expect(await names()).toEqual(['Zeta Ordine', 'Senza codice Ordine', 'Mid Ordine', 'Alfa Ordine']);

  // Scelta salvata per utente nel browser
  await page.reload();
  await expect(page.getByTestId('project-sort-key')).toHaveValue('name');
  await expect(page.getByTestId('project-sort-dir')).toHaveAttribute('data-dir', 'desc');
  await page.getByTestId('project-sort-key').selectOption('code');
  await page.getByTestId('project-sort-dir').click();
});

test('Gantt does not keep the tasks of a deleted project (no page reload)', async ({ page, request }) => {
  const call = await adminApi(request);
  const project = await createProject(call, { name: 'Progetto Da Eliminare E2E' });
  const task = await call<{ id: number }>('POST', `/projects/${project.id}/tasks`, {
    name: 'Task Fantasma',
    planned_hours: 8,
    start_date: '2027-11-01',
    due_date: '2027-11-05',
  });

  await page.goto(`/gantt?project=${project.id}&date=2027-11-01`);
  await expect(page.getByTestId(`gantt-row-${task.id}`)).toContainText('Task Fantasma');

  // Navigazione interna (senza ricaricare): elimina il progetto e torna al Gantt
  await page.locator('a[href="/projects"]').first().click();
  await page.getByRole('searchbox').fill('Da Eliminare');
  await page.getByRole('link', { name: 'Progetto Da Eliminare E2E' }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByText('Deleted')).toBeVisible();

  await page.locator('a[href="/gantt"]').first().click();
  await expect(page.getByTestId('gantt-project')).toBeVisible();
  await expect(page.getByTestId('gantt-project').locator(`option[value="${project.id}"]`)).toHaveCount(0);
  await expect(page.getByTestId(`gantt-row-${task.id}`)).toHaveCount(0);
  await expect(page.getByText('Task Fantasma')).toHaveCount(0);
  await page.screenshot({ path: `${SCREENSHOTS}/b2-gantt-after-delete.png` });
});

test('cleanup: remove the projects with a code created by this file', async ({ request }) => {
  const call = await adminApi(request);
  const projects = await call<{ id: number; code: string | null }[]>('GET', '/projects');
  for (const project of projects.filter((item) => item.code?.startsWith('E2E-'))) await call('DELETE', `/projects/${project.id}`);
  const remaining = await call<{ code: string | null }[]>('GET', '/projects');
  expect(remaining.filter((item) => item.code?.startsWith('E2E-'))).toEqual([]);
});
