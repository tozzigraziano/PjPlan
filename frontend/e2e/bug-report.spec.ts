import { expect, test } from '@playwright/test';
import { ADMIN, adminApi, login, SCREENSHOTS } from './helpers.ts';

// Feedback 52: segnalazione bug da qualsiasi pagina con screenshot facoltativo, notifica agli admin e gestione nella
// pagina «Segnalazioni bug». Un utente senza permessi speciali può inviare ma non leggere le segnalazioni.
test.describe.configure({ mode: 'serial' });

const REPORTER = { email: 'segnalatore.e2e@example.com', password: 'Segnala!2027' };
// PNG 1x1 valido
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);
const TITLE = 'Il planner resta bianco';

test('a user without special permissions reports a bug from the planner with an optional screenshot', async ({ page, request }) => {
  const call = await adminApi(request);
  await call('POST', '/users', { email: REPORTER.email, password: REPORTER.password, role: 'project_manager' });

  await login(page, REPORTER.email, REPORTER.password);
  await page.goto('/planning?view=day&project=4&token=SEGRETO');
  await expect(page.getByTestId('bug-report-button')).toBeVisible();
  await page.getByTestId('bug-report-button').click();

  const dialog = page.getByRole('dialog', { name: 'Report a bug' });
  await dialog.getByTestId('bug-report-title').fill(TITLE);
  await dialog.getByTestId('bug-report-description').fill('Dopo aver filtrato per progetto la griglia non compare');

  // Dati tecnici in sola lettura: percorso e filtri del planner, mai i valori sensibili
  await dialog.getByText('Technical data included').click();
  const details = dialog.getByTestId('bug-report-details');
  await expect(details).toContainText('/planning?view=day&project=4&token=[redacted]');
  await expect(details).toContainText('Planner: view');
  await expect(details).not.toContainText('SEGRETO');

  // Nessuno screenshot automatico: lo sceglie l'utente, vede l'anteprima e può rimuoverlo
  await expect(dialog.getByTestId('bug-report-preview')).toHaveCount(0);
  await dialog.getByTestId('bug-report-file').setInputFiles({ name: 'schermata.png', mimeType: 'image/png', buffer: PNG });
  await expect(dialog.getByTestId('bug-report-preview')).toBeVisible();
  await dialog.getByTestId('bug-report-remove').click();
  await expect(dialog.getByTestId('bug-report-preview')).toHaveCount(0);
  await dialog.getByTestId('bug-report-file').setInputFiles({ name: 'schermata.png', mimeType: 'image/png', buffer: PNG });
  await expect(dialog.getByTestId('bug-report-preview')).toBeVisible();
  await page.screenshot({ path: `${SCREENSHOTS}/bug-report-dialog.png` });

  await dialog.getByTestId('bug-report-submit').click();
  await expect(page.getByText('Report sent to the administrators. Thank you!')).toBeVisible();
  await expect(dialog).toHaveCount(0);

  // Senza la chiave bug_reports non c'è voce di menu né accesso alla pagina
  await expect(page.getByTestId('nav-bug-reports')).toHaveCount(0);
  await page.goto('/admin/bug-reports');
  await expect(page.getByRole('heading', { name: 'Access denied' })).toBeVisible();
});

test('the admin is notified and manages the report: screenshot, close, reopen and delete', async ({ page }) => {
  await login(page, ADMIN.email, ADMIN.password);

  await page.getByTestId('notification-bell').click();
  const panel = page.getByTestId('notification-panel');
  await expect(panel).toContainText(`New bug report from ${REPORTER.email}: ${TITLE}`);
  await panel.getByText(`New bug report from ${REPORTER.email}`).click();
  await expect(page).toHaveURL(/\/admin\/bug-reports$/);

  const row = page.getByTestId('bug-reports-table').locator('tr', { hasText: TITLE });
  await expect(row).toContainText(REPORTER.email);
  await expect(row).toContainText('/planning?view=day&project=4&token=[redacted]');
  await row.getByTestId('bug-report-open').click();

  const detail = page.getByRole('dialog', { name: 'Bug report' });
  await expect(detail).toContainText('Dopo aver filtrato per progetto la griglia non compare');
  await expect(detail).toContainText('Planner: view');
  // Screenshot scaricato con la richiesta autenticata e mostrato come immagine
  const image = detail.getByTestId('bug-report-screenshot').locator('img');
  await expect(image).toBeVisible();
  await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBeGreaterThan(0);
  await page.screenshot({ path: `${SCREENSHOTS}/bug-report-admin-detail.png` });

  await detail.getByTestId('bug-report-toggle').click();
  await expect(detail.getByText('Reopen report')).toBeVisible();
  await detail.getByRole('button', { name: 'Close', exact: true }).first().click();
  await expect(row).toContainText('Closed');

  await page.getByTestId('bug-status-filter').selectOption('open');
  await expect(page.getByTestId('bug-reports-table')).toHaveCount(0);
  await page.getByTestId('bug-status-filter').selectOption('closed');
  await row.getByTestId('bug-report-open').click();
  await page.getByRole('dialog', { name: 'Bug report' }).getByTestId('bug-report-delete').click();
  await page.getByRole('dialog', { name: 'Delete report' }).getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.getByText('No bug reports.')).toBeVisible();
});
