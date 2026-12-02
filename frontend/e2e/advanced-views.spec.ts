import { expect, test, type Page } from '@playwright/test';
import { ADMIN, adminApi, createResource, login, SCREENSHOTS } from './helpers.ts';

// Viste avanzate (Fase 5b2): dashboard, Gantt, Kanban, carico risorse, avvisi, calendario, mappa, revisione e annotazioni.
// I dati sono creati via API (nomi univoci) e le date sono fisse (marzo 2027) per rendere i test deterministici.
test.describe.configure({ mode: 'serial' });

const PROJECT = 'Progetto Viste';
const MONDAY = '2027-03-01';

type Call = Awaited<ReturnType<typeof adminApi>>;
interface Ids {
  resource: number;
  client: number;
  project: number;
  closedProject: number;
  ganttTask: number;
  undatedTask: number;
  overTask: number;
  kanbanA: number;
  kanbanB: number;
  rollbackTask: number;
  annotatedTask: number;
  ganttSlot: number;
}
let ids: Ids;

test.beforeAll(async ({ request }) => {
  const call: Call = await adminApi(request);
  const resource = await createResource(request, 'Livia', 'Gantt');
  const client = await call<{ id: number }>('POST', '/clients', { name: 'Cliente Viste' });
  await call('POST', `/clients/${client.id}/addresses`, { label: 'Sede Torino', address: 'Via Po 1', city: 'Torino', lat: 45.07, lng: 7.69 });
  await call('POST', `/clients/${client.id}/addresses`, { label: 'Magazzino senza coordinate', address: 'Via Ignota 5', city: 'Roma' });
  const addresses = await call<{ id: number; label: string }[]>('GET', `/clients/${client.id}/addresses`);
  const torino = addresses.find((a) => a.label === 'Sede Torino')!;

  const project = await call<{ id: number }>('POST', '/projects', { name: PROJECT, client_id: client.id });
  const revision = await call<{ id: number }>('POST', `/projects/${project.id}/revisions`, { code: 'R1', title: 'Prima emissione' });
  await call('POST', `/projects/${project.id}/milestones`, { name: 'Consegna E2E', date: '2027-03-15' });
  const task = (body: Record<string, unknown>) => call<{ id: number }>('POST', `/projects/${project.id}/tasks`, body);

  const ganttTask = await task({ name: 'Task Gantt', planned_hours: 16, start_date: MONDAY, due_date: '2027-03-12', revision_id: revision.id, location_type: 'cliente', address_id: torino.id });
  const undatedTask = await task({ name: 'Task Senza Date', planned_hours: 4 });
  const overTask = await task({ name: 'Task Eccedente', planned_hours: 4, status: 'in_progress' });
  const kanbanA = await task({ name: 'Task Kanban A', planned_hours: 8 });
  const kanbanB = await task({ name: 'Task Kanban B', planned_hours: 8 });
  const annotatedTask = await task({ name: 'Task Annotato', planned_hours: 2, annotation: 'Verificare la quota' });

  const slot = await call<{ slot: { id: number } }>('POST', `/tasks/${ganttTask.id}/slots`, { resource_id: resource.id, start_date: MONDAY, end_date: '2027-03-02', allocated_hours: 16 });
  await call('POST', `/tasks/${overTask.id}/slots`, { resource_id: resource.id, start_date: '2027-03-03', end_date: '2027-03-03', allocated_hours: 4 });
  await call('POST', `/resources/${resource.id}/absences`, { start_date: '2027-03-08', end_date: '2027-03-09', type: 'ferie', approved: true });
  await call('POST', '/meetings', { project_id: project.id, title: 'Riunione E2E', date: '2027-03-10', resource_ids: [resource.id] });

  const closedProject = await call<{ id: number }>('POST', '/projects', { name: 'Progetto Rollback' });
  const rollbackTask = await call<{ id: number }>('POST', `/projects/${closedProject.id}/tasks`, { name: 'Task Rollback', planned_hours: 3 });

  ids = {
    resource: resource.id,
    client: client.id,
    project: project.id,
    closedProject: closedProject.id,
    ganttTask: ganttTask.id,
    undatedTask: undatedTask.id,
    overTask: overTask.id,
    kanbanA: kanbanA.id,
    kanbanB: kanbanB.id,
    rollbackTask: rollbackTask.id,
    annotatedTask: annotatedTask.id,
    ganttSlot: slot.slot.id,
  };
});

test.beforeEach(async ({ page }) => {
  await login(page, ADMIN.email, ADMIN.password);
});

const widgetOrder = (page: Page) => page.locator('[data-testid="widget-grid"] > section').evaluateAll((els) => els.map((el) => el.getAttribute('data-testid')));

test('lands on the dashboard after login and lists the new views in the menu', async ({ page }) => {
  await expect(page).toHaveURL(/\/dashboard$/);
  for (const id of ['dashboard', 'gantt', 'kanban', 'resource-load', 'calendar', 'alerts', 'review', 'annotations', 'map']) {
    await expect(page.getByTestId(`nav-${id}`)).toBeVisible();
  }
});

test('logging hours beyond the plan makes the task show up in the alerts view (and the menu badge)', async ({ page }) => {
  await page.goto(`/projects/${ids.project}/tasks/${ids.overTask}`);
  const form = page.getByTestId('time-log-form');
  await form.getByLabel('Resource').selectOption({ label: 'Livia Gantt' });
  await form.getByLabel('Date').fill('2027-03-03');
  await form.getByLabel('Hours').fill('6');
  await form.getByRole('button', { name: 'Log hours' }).click();
  await expect(page.getByText('Hours logged: the task exceeds the plan by 2 h')).toBeVisible();

  await page.getByTestId('nav-alerts').click();
  const group = page.getByTestId('alerts-group-over_planned_tasks');
  await expect(group).toContainText('Task Eccedente');
  await expect(group).toContainText('6 h logged out of 4 h planned (+2 h)');
  await expect(page.getByTestId('nav-alerts-count')).toBeVisible();
  await group.getByRole('link', { name: 'Open' }).first().click();
  await expect(page).toHaveURL(new RegExp(`/projects/${ids.project}/tasks/\\d+$`));

  // Filtro sui giorni di anticipo e aggiornamento
  await page.goto('/alerts');
  await page.getByTestId('alerts-days').selectOption('30');
  await expect(page).toHaveURL(/days=30/);
  await page.getByTestId('alerts-refresh').click();
  await expect(page.getByTestId('alerts-group-over_planned_tasks')).toContainText('Task Eccedente');
});

test('dashboard shows KPI charts and keeps the customised layout after a reload', async ({ page }) => {
  await page.goto('/dashboard');
  await page.getByTestId('dash-filter-project').selectOption({ label: PROJECT });
  const hours = page.getByTestId('chart-hours');
  await expect(hours).toBeVisible();
  await expect(hours).toHaveAttribute('aria-label', 'Hours: 42 planned, 6 logged, 38 remaining.');
  await expect(page.getByTestId('chart-status')).toHaveAttribute('aria-label', /Open: 5, In progress: 1, Completed: 0/);
  await expect(page.getByTestId('chart-projects')).toHaveAttribute('aria-label', 'Projects: 1 open, 0 closed.');
  await expect(page.getByTestId('kpi-over-planned')).toHaveText('1');
  // Chart.js ha disegnato davvero sul canvas
  for (const id of ['chart-hours', 'chart-status', 'chart-projects']) {
    const drawn = await page.getByTestId(id).evaluate((el) => {
      const canvas = el as HTMLCanvasElement;
      const data = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data;
      for (let i = 3; i < data.length; i += 4) if (data[i] !== 0) return true;
      return false;
    });
    expect(drawn, id).toBe(true);
  }
  await expect(page.getByTestId('widget-resourceLoad')).toBeVisible();
  await expect(page.getByTestId('chart-resource-load')).toBeVisible();

  expect(await widgetOrder(page)).toEqual(['widget-projects', 'widget-hours', 'widget-tasksByStatus', 'widget-overPlanned', 'widget-resourceLoad', 'widget-deadlines', 'widget-alerts']);
  await page.getByRole('button', { name: 'Customize' }).click();
  await page.getByTestId('customize-hours').getByRole('checkbox').uncheck();
  await page.getByRole('button', { name: 'Move Alerts up' }).click();
  await page.getByRole('button', { name: 'Move Alerts up' }).click();
  const expected = ['widget-projects', 'widget-tasksByStatus', 'widget-overPlanned', 'widget-alerts', 'widget-resourceLoad', 'widget-deadlines'];
  expect(await widgetOrder(page)).toEqual(expected);
  await page.getByTestId('dash-sort').selectOption('name');

  await page.reload();
  await expect(page.getByTestId('widget-grid')).toBeVisible();
  expect(await widgetOrder(page)).toEqual(expected);
  await expect(page.getByTestId('dash-sort')).toHaveValue('name');
  await expect(page.getByTestId('dash-filter-project')).toHaveValue(String(ids.project));
  await expect(page.getByTestId('widget-hours')).toHaveCount(0);

  await page.getByRole('button', { name: 'Customize' }).click();
  await page.getByRole('button', { name: 'Reset to default' }).click();
  expect((await widgetOrder(page))[1]).toBe('widget-hours');
});

test('kanban: dragging a card changes the task status; the status selector does it from the keyboard', async ({ page, request }) => {
  const call = await adminApi(request);
  await page.goto(`/kanban?project=${ids.project}`);
  const board = page.getByTestId('kanban-board');
  await expect(board).toBeVisible();
  await expect(page.getByTestId('kanban-col-open').getByTestId(`kanban-card-${ids.kanbanA}`)).toBeVisible();

  await page.getByTestId(`kanban-card-${ids.kanbanA}`).dragTo(page.getByTestId('kanban-col-in_progress'));
  await expect(page.getByText('"Task Kanban A" → In progress')).toBeVisible();
  await expect(page.getByTestId('kanban-col-in_progress').getByTestId(`kanban-card-${ids.kanbanA}`)).toBeVisible();
  // L'interfaccia aggiorna subito la scheda (ottimistico): il salvataggio sul server può arrivare un istante dopo
  await expect.poll(async () => (await call<{ status: string }>('GET', `/tasks/${ids.kanbanA}`)).status).toBe('in_progress');

  const select = page.getByTestId(`kanban-status-${ids.kanbanB}`);
  await select.focus();
  await select.selectOption('completed');
  await expect(page.getByTestId('kanban-col-completed').getByTestId(`kanban-card-${ids.kanbanB}`)).toBeVisible();
  await expect.poll(async () => (await call<{ remaining_hours: number }>('GET', `/tasks/${ids.kanbanB}`)).remaining_hours).toBe(0);
  await page.screenshot({ path: `${SCREENSHOTS}/v-kanban-moved.png` });
});

test('kanban: a refused status change (project closed meanwhile) rolls the card back and shows the error', async ({ page, request }) => {
  const call = await adminApi(request);
  await page.goto(`/kanban?project=${ids.closedProject}`);
  const card = page.getByTestId(`kanban-card-${ids.rollbackTask}`);
  await expect(page.getByTestId('kanban-col-open').getByTestId(`kanban-card-${ids.rollbackTask}`)).toBeVisible();
  // Il progetto viene chiuso da un altro utente mentre la bacheca è aperta
  await call('PUT', `/projects/${ids.closedProject}`, { status: 'closed' });
  await page.getByTestId(`kanban-status-${ids.rollbackTask}`).selectOption('paused');
  await expect(page.getByText('The project is closed: reopen it before making changes.')).toBeVisible();
  await expect(page.getByTestId('kanban-col-open').getByTestId(`kanban-card-${ids.rollbackTask}`)).toBeVisible();
  await expect(page.getByTestId(`kanban-status-${ids.rollbackTask}`)).toHaveValue('open');
  await expect(card).toHaveCount(1);
  // Dopo il ricaricamento i task del progetto chiuso non sono più modificabili
  await page.reload();
  await expect(page.getByTestId(`kanban-status-${ids.rollbackTask}`)).toBeDisabled();
});

test('project Gantt: bars for dated tasks, no bar for undated ones, milestones, today marker and zoom', async ({ page }) => {
  await page.goto(`/gantt?project=${ids.project}`);
  const gantt = page.getByTestId('project-gantt');
  await expect(gantt).toBeVisible();
  const bar = page.getByTestId(`gantt-bar-${ids.ganttTask}`);
  await expect(bar).toBeVisible();
  const week = (await bar.boundingBox())!;
  expect(week.width).toBeGreaterThan(10);
  await expect(page.getByTestId(`gantt-row-${ids.undatedTask}`)).toContainText('No dates');
  await expect(page.getByTestId(`gantt-bar-${ids.undatedTask}`)).toHaveCount(0);
  await expect(page.getByTestId('gantt-milestones')).toContainText('Consegna E2E');
  await expect(page.getByTestId('gantt-today')).toBeVisible();
  await expect(gantt).toContainText('Revision R1');

  await page.getByTestId('gantt-zoom-day').click();
  await expect(page).toHaveURL(/zoom=day/);
  const width = async () => (await bar.boundingBox())?.width ?? 0;
  // Zoom giorno: barra più larga della vista settimana; zoom mese: più stretta
  await expect.poll(width).toBeGreaterThan(week.width * 1.5);
  await page.getByTestId('gantt-zoom-month').click();
  await expect(page).toHaveURL(/zoom=month/);
  await expect.poll(width).toBeLessThan(week.width);
  await page.screenshot({ path: `${SCREENSHOTS}/v-gantt-project.png` });
});

test('resource Gantt: shows the slot of the resource with its absences', async ({ page }) => {
  await page.goto(`/gantt?mode=resource&zoom=day&date=${MONDAY}&resource=${ids.resource}`);
  const gantt = page.getByTestId('resource-gantt');
  await expect(gantt).toBeVisible();
  await expect(gantt.getByTestId(`slot-${ids.ganttSlot}`)).toBeVisible();
  await expect(gantt.locator('[data-date="2027-03-08"]')).toHaveClass(/absence/);
  await expect(page.getByTestId(`lane-summary-${ids.resource}`)).toContainText('20 /');
  // La vista è di sola lettura: nessun slot trascinabile
  await expect(gantt.getByTestId(`slot-${ids.ganttSlot}`)).toHaveAttribute('draggable', 'false');
  await page.getByTestId('gantt-mode-project').click();
  await expect(page.getByTestId('project-gantt')).toBeVisible();
});

test('resource load: allocated vs available hours per week, with absences reducing availability', async ({ page }) => {
  await page.goto(`/resource-load?date=${MONDAY}&project=${ids.project}`);
  await expect(page.getByTestId('load-table')).toBeVisible();
  const first = page.getByTestId(`load-cell-${ids.resource}-${MONDAY}`);
  await expect(first).toContainText('20');
  await expect(first).toContainText('/40');
  await expect(first).toHaveClass(/heat-mid/);
  // Ferie lunedì-martedì della settimana successiva: 24 h disponibili
  await expect(page.getByTestId(`load-cell-${ids.resource}-2027-03-08`)).toContainText('/24');
  await expect(page.getByTestId(`load-total-${ids.resource}`)).toContainText('20');
  await first.getByRole('link').click();
  await expect(page).toHaveURL(/\/planning\?view=week&date=2027-03-01/);
});

test('calendar: shows the due date, milestone, meeting and absence, navigates months and filters by type', async ({ page }) => {
  await page.goto('/calendar?month=2027-03');
  await expect(page.getByTestId('calendar-month')).toHaveText('March 2027');
  await expect(page.getByTestId('cal-day-2027-03-12').locator('.cal-chip', { hasText: 'Task Gantt' })).toBeVisible();
  await expect(page.getByTestId('cal-day-2027-03-15').locator('.cal-chip', { hasText: 'Consegna E2E' })).toBeVisible();
  await expect(page.getByTestId('cal-day-2027-03-10').locator('.cal-chip', { hasText: 'Riunione E2E' })).toBeVisible();
  await expect(page.getByTestId('cal-day-2027-03-08').locator('.cal-chip', { hasText: 'Livia Gantt' })).toBeVisible();

  await page.getByTestId('calendar-next').click();
  await expect(page.getByTestId('calendar-month')).toHaveText('April 2027');
  await page.getByTestId('calendar-prev').click();
  await expect(page.getByTestId('calendar-month')).toHaveText('March 2027');

  await page.getByTestId('calendar-project').selectOption({ label: PROJECT });
  // I filtri sono nell'URL: la modifica si applica dopo la navigazione, quindi si attende lo stato invece di usare uncheck()
  const dueType = page.getByRole('checkbox', { name: 'Task due date' });
  await dueType.click();
  await expect(dueType).not.toBeChecked();
  await expect(page.locator('.cal-chip', { hasText: 'Task Gantt' })).toHaveCount(0);
  await expect(page.getByTestId('cal-day-2027-03-15').locator('.cal-chip', { hasText: 'Consegna E2E' })).toBeVisible();
  await dueType.click();
  await expect(dueType).toBeChecked();

  await page.getByTestId('cal-day-2027-03-12').locator('.cal-day-number').click();
  await expect(page.getByTestId('calendar-day-panel')).toContainText('Task Gantt');
  await page.getByTestId('cal-day-2027-03-12').locator('.cal-chip', { hasText: 'Task Gantt' }).click();
  await expect(page).toHaveURL(new RegExp(`/projects/${ids.project}/tasks/${ids.ganttTask}$`));
});

test('map: markers for addresses with coordinates, the others listed; tiles failing is handled gracefully', async ({ page }) => {
  await page.route(/tile\.openstreetmap\.org/, (route) => route.abort());
  await page.goto('/map');
  await page.getByTestId('map-filter-client').selectOption({ label: 'Cliente Viste' });
  await expect(page.getByTestId('map-summary')).toHaveText('On the map: 1 · without coordinates: 1');
  await expect(page.locator('.leaflet-marker-icon')).toHaveCount(1);
  await expect(page.getByTestId('map-tiles-offline')).toBeVisible();
  await expect(page.getByTestId('map-unlocated')).toContainText('Magazzino senza coordinate');
  await expect(page.getByTestId('map-located')).toContainText('Sede Torino');
  await expect(page.getByTestId('map-located')).toContainText('1'); // task Gantt presso l'indirizzo

  await page.locator('.leaflet-marker-icon').click();
  const popup = page.locator('.leaflet-popup');
  await expect(popup).toContainText('Sede Torino');
  await expect(popup).toContainText('Task Gantt');
  await page.screenshot({ path: `${SCREENSHOTS}/v-map-popup.png` });
  await popup.getByRole('link', { name: 'Task Gantt' }).click();
  await expect(page).toHaveURL(new RegExp(`/projects/${ids.project}/tasks/${ids.ganttTask}$`));
});

test('task review: filter, sort and quick status change', async ({ page }) => {
  await page.goto(`/review?project=${ids.project}`);
  const table = page.getByTestId('review-table');
  await expect(table).toBeVisible();
  await expect(page.getByTestId('review-count')).toHaveText('Tasks shown: 6');
  await page.getByTestId('review-sort-planned').click();
  await page.getByTestId('review-sort-planned').click();
  await expect(table.locator('tbody tr').first()).toContainText('Task Gantt'); // 16 h: il più alto
  await expect(page.getByTestId(`review-row-${ids.overTask}`)).toContainText('+2');
  await expect(page.getByTestId(`review-row-${ids.undatedTask}`)).toContainText('No deadline');

  await page.getByTestId('review-filter-deadline').selectOption('no_deadline');
  await expect(page.getByTestId(`review-row-${ids.ganttTask}`)).toHaveCount(0);
  await page.getByTestId('review-filter-deadline').selectOption('');
  const overOnly = page.getByLabel('Only over planned');
  await overOnly.click();
  await expect(overOnly).toBeChecked();
  await expect(page.getByTestId('review-count')).toHaveText('Tasks shown: 1');

  await overOnly.click();
  await expect(overOnly).not.toBeChecked();
  await page.getByTestId(`review-status-${ids.undatedTask}`).selectOption('paused');
  await expect(page.getByText('"Task Senza Date" → Paused')).toBeVisible();
  await expect(page.getByTestId(`review-status-${ids.undatedTask}`)).toHaveValue('paused');
});

test('annotations: lists annotated tasks and edits one', async ({ page }) => {
  await page.goto(`/annotations?project=${ids.project}`);
  await expect(page.getByTestId('annotation-list')).toContainText('Verificare la quota');
  await expect(page.getByTestId(`annotation-${ids.ganttTask}`)).toHaveCount(0);
  await page.getByTestId(`annotation-edit-${ids.annotatedTask}`).click();
  await page.getByTestId(`annotation-input-${ids.annotatedTask}`).fill('Quota verificata il 10 marzo');
  await page.getByTestId(`annotation-save-${ids.annotatedTask}`).click();
  await expect(page.getByText('Annotation saved')).toBeVisible();
  await expect(page.getByTestId(`annotation-${ids.annotatedTask}`)).toContainText('Quota verificata il 10 marzo');

  // "Da annotare": i task aperti senza annotazione
  await page.getByTestId('annotations-mode-without').click();
  await expect(page.getByTestId(`annotation-${ids.ganttTask}`)).toBeVisible();
  await expect(page.getByTestId(`annotation-${ids.annotatedTask}`)).toHaveCount(0);
});

test('screenshots of every new page (light, dark, 390px mobile)', async ({ page }) => {
  test.setTimeout(180_000);
  const pages: { name: string; url: string; ready: () => ReturnType<Page['locator']> }[] = [
    { name: 'dashboard', url: '/dashboard', ready: () => page.getByTestId('chart-resource-load') },
    { name: 'gantt-project', url: `/gantt?project=${ids.project}`, ready: () => page.getByTestId(`gantt-bar-${ids.ganttTask}`) },
    { name: 'gantt-resource', url: `/gantt?mode=resource&zoom=day&date=${MONDAY}`, ready: () => page.getByTestId('resource-gantt') },
    { name: 'kanban', url: `/kanban?project=${ids.project}`, ready: () => page.getByTestId('kanban-board') },
    { name: 'resource-load', url: `/resource-load?date=${MONDAY}`, ready: () => page.getByTestId('load-table') },
    { name: 'alerts', url: '/alerts', ready: () => page.getByTestId('alerts-group-over_planned_tasks') },
    { name: 'review', url: `/review?project=${ids.project}`, ready: () => page.getByTestId('review-table') },
    { name: 'annotations', url: `/annotations?mode=all&project=${ids.project}`, ready: () => page.getByTestId('annotation-list') },
    { name: 'map', url: '/map', ready: () => page.locator('.leaflet-marker-icon').first() },
    { name: 'calendar', url: '/calendar?month=2027-03&day=2027-03-12', ready: () => page.getByTestId('calendar-day-panel') },
  ];
  await page.route(/tile\.openstreetmap\.org/, (route) => route.abort());
  const shoot = async (suffix: string) => {
    for (const entry of pages) {
      await page.goto(entry.url);
      await expect(entry.ready()).toBeVisible();
      await page.screenshot({ path: `${SCREENSHOTS}/v-${entry.name}-${suffix}.png` });
    }
  };
  await shoot('light');
  await page.getByTestId('theme-toggle').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await shoot('dark');
  await page.getByTestId('theme-toggle').click();
  await page.setViewportSize({ width: 390, height: 844 });
  await shoot('mobile');
});
