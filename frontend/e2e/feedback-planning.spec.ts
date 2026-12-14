import { expect, test, type Page } from '@playwright/test';
import { ADMIN, adminApi, createResource, login, SCREENSHOTS } from './helpers.ts';

// Feedback utente (batch 1): straordinario negli slot, avvisi di sovraccarico solo oltre la capacità,
// collegamenti multipli tra task con ricalcolo delle date, nessun campo «Sede» nel modulo del task.
test.describe.configure({ mode: 'serial' });

test.beforeEach(async ({ page }) => {
  await login(page, ADMIN.email, ADMIN.password);
});

type Call = Awaited<ReturnType<typeof adminApi>>;

async function createProject(call: Call, name: string) {
  return call<{ id: number }>('POST', '/projects', { name });
}
const createTask = (call: Call, projectId: number, body: Record<string, unknown>) =>
  call<{ id: number }>('POST', `/projects/${projectId}/tasks`, { planned_hours: 8, ...body });

/** Lunedì successivo a oggi (la finestra degli avvisi parte da oggi). */
function nextMonday(): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + (((8 - date.getUTCDay()) % 7) || 7));
  return date.toISOString().slice(0, 10);
}
function addDays(iso: string, days: number): string {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

async function openAssign(page: Page, taskName: string, date: string) {
  await page.goto(`/planning?view=day&date=${date}`);
  const card = page.locator('.task-card', { hasText: taskName });
  await expect(card).toBeVisible();
  await card.getByRole('button', { name: 'Assign…' }).click();
  return page.getByTestId('slot-dialog');
}

test('assigns overtime on a slot: capacity preview, saved slot, badge and lane summary', async ({ page, request }) => {
  const call = await adminApi(request);
  const resource = await createResource(request, 'Olga', 'Straordinari');
  const project = await createProject(call, 'Progetto Straordinario');
  await createTask(call, project.id, { name: 'Task Straordinario', planned_hours: 60 });
  const monday = '2027-05-10';

  const dialog = await openAssign(page, 'Task Straordinario', monday);
  await dialog.locator('select[name="slot-resource"]').selectOption(String(resource.id));
  await dialog.locator('input[name="slot-start"]').fill(monday);
  await dialog.locator('input[name="slot-end"]').fill('2027-05-14');
  await dialog.locator('input[name="slot-hours"]').fill('50');
  // Senza straordinario 50 h superano la capacità di 40 h
  await expect(page.getByTestId('slot-preview')).toContainText('exceed the slot capacity');

  await dialog.getByLabel('Overtime per day (h)').fill('2');
  await expect(page.getByTestId('slot-preview-overtime')).toContainText('Normal capacity 40 h + overtime 10 h = 50 h');
  await expect(page.getByTestId('slot-preview').locator('.issue-error')).toHaveCount(0);
  await page.screenshot({ path: `${SCREENSHOTS}/overtime-slot-dialog.png` });
  await dialog.getByRole('button', { name: 'Assign' }).click();
  await expect(page.getByText('Slot created')).toBeVisible();

  const lane = page.getByTestId(`lane-${resource.id}`);
  await expect(lane.locator('[data-testid^="slot-overtime-"]')).toHaveText('+2h');
  await expect(page.getByTestId(`lane-summary-${resource.id}`)).toContainText('50 / 80 h');
  await expect(page.getByTestId(`lane-overtime-${resource.id}`)).toContainText('+10 h OT');
  // 10 h al giorno = 8 normali + 2 di straordinario dichiarato: nessun sovraccarico
  await expect(lane.locator('.slot.conflict')).toHaveCount(0);
  await expect(lane.locator('.day-cell.overloaded')).toHaveCount(0);
  await page.screenshot({ path: `${SCREENSHOTS}/overtime-planner.png` });
});

test('overlapping slots within capacity raise no alert, exceeding the capacity does', async ({ page, request }) => {
  const call = await adminApi(request);
  const resource = await createResource(request, 'Paolo', 'Sovrapposti');
  const project = await createProject(call, 'Progetto Sovrapposizioni');
  const first = await createTask(call, project.id, { name: 'Task Uno', planned_hours: 20, holiday_work: true });
  await createTask(call, project.id, { name: 'Task Due', planned_hours: 20, holiday_work: true });
  await createTask(call, project.id, { name: 'Task Tre', planned_hours: 4, holiday_work: true });
  const monday = nextMonday();
  const friday = addDays(monday, 4);
  const slot = { resource_id: resource.id, start_date: monday, end_date: friday, allow_holidays: true };
  await call('POST', `/tasks/${first.id}/slots`, { ...slot, allocated_hours: 20 });

  // Secondo task sullo stesso periodo: 4 + 4 ore al giorno, entro le 8 ore
  const dialog = await openAssign(page, 'Task Due', monday);
  await dialog.locator('select[name="slot-resource"]').selectOption(String(resource.id));
  await dialog.locator('input[name="slot-start"]').fill(monday);
  await dialog.locator('input[name="slot-end"]').fill(friday);
  await dialog.locator('input[name="slot-hours"]').fill('20');
  await expect(page.getByTestId('slot-preview')).toContainText('No conflicts detected.');
  await dialog.getByRole('button', { name: 'Assign' }).click();
  await expect(page.getByText('Slot created')).toBeVisible();
  await expect(page.getByText('Slot saved with warnings')).toHaveCount(0);

  const lane = page.getByTestId(`lane-${resource.id}`);
  await expect(lane.locator('.slot')).toHaveCount(2);
  await expect(lane.locator('.slot.conflict')).toHaveCount(0);
  await page.goto('/alerts');
  await page.getByTestId('alerts-days').selectOption('30');
  await expect(page.getByTestId('alerts-group-slot_conflicts')).toHaveCount(0);

  // Un terzo slot nello stesso lunedì porta la somma a 12 h > 8 h: sovraccarico, avviso e conflitto evidenziato
  const overloadDialog = await openAssign(page, 'Task Tre', monday);
  await overloadDialog.locator('select[name="slot-resource"]').selectOption(String(resource.id));
  await overloadDialog.locator('input[name="slot-start"]').fill(monday);
  await overloadDialog.locator('input[name="slot-end"]').fill(monday);
  await overloadDialog.locator('input[name="slot-hours"]').fill('4');
  await expect(page.getByTestId('slot-preview').locator('.issue-warning')).toContainText('exceed the resource capacity');
  await overloadDialog.getByRole('button', { name: 'Assign' }).click();
  await expect(page.getByText('Slot saved with warnings')).toBeVisible();
  await expect(page.getByTestId(`lane-${resource.id}`).locator('.slot.conflict').first()).toBeVisible();

  await page.goto('/alerts');
  await page.getByTestId('alerts-days').selectOption('30');
  const group = page.getByTestId('alerts-group-slot_conflicts');
  await expect(group).toContainText('Paolo Sovrapposti');
  await expect(group).toContainText('Overload');
  await expect(group).not.toContainText('Overlap');
  await page.screenshot({ path: `${SCREENSHOTS}/alerts-overload-only.png` });
});

test('links several tasks, recalculates the dates and propagates changes', async ({ page, request }) => {
  const call = await adminApi(request);
  const project = await createProject(call, 'Progetto Collegamenti');
  await createTask(call, project.id, { name: 'Progettazione', start_date: '2027-03-01', due_date: '2027-03-05' });
  await createTask(call, project.id, { name: 'Cablaggio', start_date: '2027-03-01', due_date: '2027-03-12' });
  await page.goto(`/projects/${project.id}`);

  await page.getByRole('button', { name: 'New task' }).click();
  const dialog = page.getByRole('dialog', { name: 'New task' });
  await dialog.getByLabel('Name', { exact: true }).fill('Collaudo');
  await dialog.getByLabel('Planned hours').fill('12');
  const startPicker = dialog.getByTestId('link-picker-start-linked');
  await startPicker.getByRole('checkbox', { name: 'Progettazione' }).check();
  await startPicker.getByRole('checkbox', { name: 'Cablaggio' }).check();
  await expect(startPicker.locator('.chip')).toHaveCount(2);
  await startPicker.getByRole('searchbox').fill('cabl');
  await expect(startPicker.getByRole('checkbox')).toHaveCount(2); // i task scelti restano visibili
  await expect(dialog.getByText('Predecessors: the task starts the day after the latest due date')).toBeVisible();
  await page.screenshot({ path: `${SCREENSHOTS}/task-links-dialog.png` });
  await dialog.getByRole('button', { name: 'Create' }).click();

  const row = page.locator('.task-row', { hasText: 'Collaudo' });
  await expect(row).toContainText('Starts after: Progettazione, Cablaggio');
  await expect(row).toContainText('13 Mar 2027');
  await expect(row).toContainText('12 h');

  // Spostando la scadenza di un predecessore il task collegato si sposta di conseguenza
  await page.getByRole('button', { name: 'Edit Cablaggio' }).click();
  const edit = page.getByRole('dialog', { name: 'Edit task' });
  await edit.getByLabel('Due date').fill('2027-03-20');
  await edit.getByRole('button', { name: 'Save' }).click();
  await expect(row).toContainText('21 Mar 2027');

  await page.getByRole('button', { name: 'Recalculate dates' }).click();
  await expect(page.getByText('Dates are already consistent with the links')).toBeVisible();

  // Un ciclo (Progettazione dopo Collaudo) è rifiutato con un messaggio chiaro
  await page.getByRole('button', { name: 'Edit Progettazione' }).click();
  const cycle = page.getByRole('dialog', { name: 'Edit task' });
  await cycle.getByTestId('link-picker-start-linked').getByRole('checkbox', { name: 'Collaudo' }).check();
  await cycle.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('would create a cycle between tasks')).toBeVisible();
  await cycle.getByRole('button', { name: 'Cancel' }).click();

  await page.screenshot({ path: `${SCREENSHOTS}/task-links-project.png`, fullPage: true });
});

test('the task dialog has no "Site" selector under the place of work', async ({ page, request }) => {
  const call = await adminApi(request);
  const client = await call<{ id: number }>('POST', '/clients', { name: 'Cliente Sede' });
  await call('POST', `/clients/${client.id}/addresses`, { label: 'Stabilimento', address: 'Via Po 1', city: 'Torino' });
  await call('POST', '/plants', { type: 'cliente', client_id: client.id, name: 'Sede di prova' });
  const project = await call<{ id: number }>('POST', '/projects', { name: 'Progetto Sede', client_id: client.id });
  await page.goto(`/projects/${project.id}`);
  await page.getByRole('button', { name: 'New task' }).click();
  const dialog = page.getByRole('dialog', { name: 'New task' });
  await dialog.getByLabel('Place of work').selectOption('cliente');
  await expect(dialog.getByLabel('Client address')).toBeVisible();
  await expect(dialog.getByLabel('Site', { exact: true })).toHaveCount(0);
  await expect(dialog.getByText('Site', { exact: true })).toHaveCount(0);
  await dialog.getByLabel('Place of work').selectOption('sede');
  await expect(dialog.getByLabel('Site', { exact: true })).toHaveCount(0);
});
