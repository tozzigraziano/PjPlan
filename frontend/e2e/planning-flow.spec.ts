import { expect, test, type Page } from '@playwright/test';
import { ADMIN, createResource, login, SCREENSHOTS } from './helpers.ts';

// Flusso principale: Cliente → Progetto → Task, assegnazione drag-and-drop su una risorsa, riduzione delle date
// con restituzione delle ore al task, spostamento dello slot e consuntivo con eccedenza.
test.describe.configure({ mode: 'serial' });

const CLIENT = 'Cliente E2E';
const PROJECT = 'Progetto E2E';
const TASK = 'Montaggio E2E';
const MONDAY = '2027-03-01';

let resourceId: number;
let taskUrl: string;

const kpi = (page: Page, name: string) => page.getByTestId(`kpi-${name}`);
const barWidth = (page: Page, testId: string) =>
  page.getByTestId('task-summary').getByTestId(testId).evaluate((el) => (el as HTMLElement).style.width);

test.beforeAll(async ({ request }) => {
  resourceId = (await createResource(request, 'Marco', 'Verdi')).id;
});

test.beforeEach(async ({ page }) => {
  await login(page, ADMIN.email, ADMIN.password);
});

test('creates a client with an address and a project with a task', async ({ page }) => {
  await page.getByTestId('nav-clients').click();
  await page.getByRole('button', { name: 'New client' }).click();
  const dialog = page.getByRole('dialog', { name: 'New client' });
  await dialog.getByLabel('Name').fill(CLIENT);
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { level: 1, name: CLIENT })).toBeVisible();

  await page.getByRole('button', { name: 'New address' }).click();
  const addressDialog = page.getByRole('dialog', { name: 'New address' });
  await addressDialog.getByLabel('Label').fill('Sede operativa');
  await addressDialog.getByLabel('Address', { exact: true }).fill('Via Garibaldi 10');
  await addressDialog.getByLabel('City').fill('Torino');
  await addressDialog.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Via Garibaldi 10')).toBeVisible();

  // Cliente → Progetto
  await page.getByRole('button', { name: 'New project' }).click();
  const projectDialog = page.getByRole('dialog', { name: 'New project' });
  await projectDialog.getByLabel('Name').fill(PROJECT);
  await projectDialog.getByRole('button', { name: 'Create' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText(PROJECT);
  await expect(page.getByRole('navigation', { name: 'Breadcrumb' })).toContainText(CLIENT);

  // Progetto → Task (luogo presso il cliente con indirizzo del cliente del progetto)
  await page.getByRole('button', { name: 'New task' }).click();
  const taskDialog = page.getByRole('dialog', { name: 'New task' });
  await taskDialog.getByLabel('Name').fill(TASK);
  await taskDialog.getByLabel('Planned hours').fill('16');
  await taskDialog.getByLabel('Place of work').selectOption('cliente');
  await taskDialog.getByLabel('Client address').selectOption({ label: 'Sede operativa – Via Garibaldi 10, Torino' });
  await taskDialog.getByRole('button', { name: 'Create' }).click();
  const row = page.locator('.task-row', { hasText: TASK });
  await expect(row).toBeVisible();
  await expect(row).toContainText('Plan 16 h · Alloc 0 h · Logged 0 h');
  await expect(page.getByTestId('project-planned-hours')).toHaveText('16 h');
});

test('assigns the task to a resource by dragging it onto the planner', async ({ page }) => {
  await page.goto(`/planning?view=day&date=${MONDAY}`);
  const card = page.locator('.task-card', { hasText: TASK });
  await expect(card).toBeVisible();
  const lane = page.getByTestId(`lane-${resourceId}`);
  await card.dragTo(lane.locator(`[data-date="${MONDAY}"]`));

  const dialog = page.getByTestId('slot-dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('select[name="slot-resource"]')).toHaveValue(String(resourceId));
  await expect(dialog.locator('input[name="slot-start"]')).toHaveValue(MONDAY);
  // 16 h su una risorsa da 8 h/giorno: lo slot proposto copre lunedì e martedì
  await expect(dialog.locator('input[name="slot-end"]')).toHaveValue('2027-03-02');
  await expect(dialog.locator('input[name="slot-hours"]')).toHaveValue('16');
  await expect(page.getByTestId('slot-preview')).toContainText('2 usable days');
  await dialog.getByRole('button', { name: 'Assign' }).click();

  await expect(page.getByText('Slot created')).toBeVisible();
  await expect(lane.locator('.slot', { hasText: TASK })).toBeVisible();
  await expect(page.getByTestId(`lane-summary-${resourceId}`)).toHaveText('16 / 80 h');
  // Tutte le ore sono assegnate: il task esce dall'elenco dei task da assegnare
  await expect(card).toHaveCount(0);
  await page.screenshot({ path: `${SCREENSHOTS}/planning-day.png` });
});

test('shortening the slot returns the hours to the task (allocated shrinks, unallocated grows)', async ({ page }) => {
  await page.goto(`/planning?view=day&date=${MONDAY}`);
  const lane = page.getByTestId(`lane-${resourceId}`);
  await lane.locator('.slot', { hasText: TASK }).getByRole('button').click();
  const dialog = page.getByTestId('slot-dialog');
  await expect(dialog.locator('input[name="slot-hours"]')).toHaveValue('16');
  await dialog.locator('input[name="slot-end"]').fill(MONDAY);
  await expect(page.getByTestId('slot-preview')).toContainText('1 usable days');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Slot updated')).toBeVisible();
  await expect(page.getByTestId(`lane-summary-${resourceId}`)).toHaveText('8 / 80 h');
  // Le 8 ore liberate tornano disponibili: il task ricompare tra quelli da assegnare
  await expect(page.locator('.task-card', { hasText: TASK })).toContainText('8 h to allocate');

  await page.locator('.task-card', { hasText: TASK }).getByRole('link', { name: TASK }).click();
  taskUrl = page.url();
  await expect(kpi(page, 'allocated')).toHaveText('8 h');
  await expect(kpi(page, 'unallocated')).toHaveText('8 h');
  expect(await barWidth(page, 'bar-allocated')).toBe('50%');
  expect(await barWidth(page, 'bar-unallocated')).toBe('50%');
});

test('moves the slot by drag-and-drop keeping its duration', async ({ page }) => {
  await page.goto(`/planning?view=day&date=${MONDAY}`);
  const lane = page.getByTestId(`lane-${resourceId}`);
  const slot = lane.locator('.slot', { hasText: TASK });
  await slot.dragTo(lane.locator('[data-date="2027-03-03"]'), { sourcePosition: { x: 20, y: 10 } });
  await expect(page.getByText('Slot updated')).toBeVisible();

  await page.goto(taskUrl);
  const slotsTable = page.getByTestId('slots-table');
  await expect(slotsTable).toContainText('3 Mar 2027 → 3 Mar 2027');
  await expect(kpi(page, 'allocated')).toHaveText('8 h');
});

test('logs hours: logged bar and completion update, exceeding the plan is highlighted but not blocked', async ({ page }) => {
  await page.goto(taskUrl);
  const form = page.getByTestId('time-log-form');
  await form.getByLabel('Resource').selectOption({ label: 'Marco Verdi' });
  await form.getByLabel('Date').fill('2027-03-03');
  await form.getByLabel('Hours').fill('4');
  await form.getByRole('button', { name: 'Log hours' }).click();
  await expect(page.getByText('Hours logged', { exact: true })).toBeVisible();
  await expect(kpi(page, 'logged')).toHaveText('4 h');
  await expect(kpi(page, 'completion')).toHaveText('25%');
  await expect(kpi(page, 'remaining')).toHaveText('12 h');
  expect(await barWidth(page, 'bar-logged')).toBe('25%');
  await expect(page.getByTestId('excess-label')).toHaveCount(0);

  await form.getByLabel('Hours').fill('14');
  await form.getByRole('button', { name: 'Log hours' }).click();
  await expect(page.getByText('Hours logged: the task exceeds the plan by 2 h')).toBeVisible();
  await expect(kpi(page, 'logged')).toHaveText('18 h');
  await expect(kpi(page, 'completion')).toHaveText('100%');
  await expect(kpi(page, 'remaining')).toHaveText('0 h');
  await expect(kpi(page, 'excess')).toHaveText('+2 h');
  await expect(page.getByTestId('task-summary').getByTestId('excess-label')).toContainText('excess +2 h');
  // Traccia scalata su 18 h: pianificato 16/18 ≈ 88.9%, eccedenza 2/18 ≈ 11.1%
  expect(parseFloat(await barWidth(page, 'bar-excess'))).toBeCloseTo(11.11, 1);
  await expect(page.getByTestId('time-logs-table').locator('tbody tr')).toHaveCount(2);
  await page.screenshot({ path: `${SCREENSHOTS}/task-bars-excess.png`, fullPage: true });
});
