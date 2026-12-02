import { expect, test } from '@playwright/test';
import { ADMIN, createResource, login, SCREENSHOTS } from './helpers.ts';

// Matrice permessi dinamica: un nuovo tipo risorsa compare automaticamente e un permesso concesso al ruolo
// "resource" si riflette nel menu dell'utente risorsa.
test.describe.configure({ mode: 'serial' });

const RESOURCE_USER = { email: 'risorsa.e2e@example.com', password: 'Risorsa!2027' };

test('new resource types appear in the permissions matrix automatically', async ({ page }) => {
  await login(page, ADMIN.email, ADMIN.password);
  await page.getByTestId('nav-resource-types').click();
  await page.getByRole('button', { name: 'New resource type' }).click();
  const dialog = page.getByRole('dialog', { name: 'New resource type' });
  await dialog.getByLabel('Name').fill('Saldatore');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('cell', { name: 'Saldatore', exact: true })).toBeVisible();

  await page.getByTestId('nav-permissions').click();
  await page.getByRole('tab', { name: 'Department manager' }).click();
  await expect(page.getByTestId('permissions-matrix')).toContainText('Resource type: Saldatore');
});

test('admin creates a resource user; a permission granted in the matrix shows up in that user\'s menu', async ({ page, browser, request }) => {
  const resource = await createResource(request, 'Giulia', 'Neri');

  // Utente con ruolo "resource" collegato alla risorsa, creato dalla schermata Utenti
  await login(page, ADMIN.email, ADMIN.password);
  await page.getByTestId('nav-users').click();
  await page.getByRole('button', { name: 'New user' }).click();
  const dialog = page.getByRole('dialog', { name: 'New user' });
  await dialog.getByLabel('Email').fill(RESOURCE_USER.email);
  await dialog.getByLabel('Password').fill(RESOURCE_USER.password);
  await dialog.getByLabel('Role').selectOption('resource');
  await dialog.getByLabel('Linked resource').selectOption(String(resource.id));
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('cell', { name: RESOURCE_USER.email, exact: true })).toBeVisible();

  // Vista dedicata del ruolo resource: atterra su "Le mie assegnazioni", senza Clienti né amministrazione
  const context = await browser.newContext({ locale: 'en-US' });
  const resourcePage = await context.newPage();
  await login(resourcePage, RESOURCE_USER.email, RESOURCE_USER.password);
  await expect(resourcePage).toHaveURL(/\/my$/);
  await expect(resourcePage.getByTestId('nav-my')).toBeVisible();
  await expect(resourcePage.getByTestId('nav-projects')).toBeVisible();
  await expect(resourcePage.getByTestId('nav-clients')).toHaveCount(0);
  await expect(resourcePage.getByTestId('nav-users')).toHaveCount(0);
  await resourcePage.goto('/clients');
  await expect(resourcePage.getByRole('heading', { name: 'Access denied' })).toBeVisible();

  // L'admin concede la lettura dei clienti al ruolo resource
  await page.getByTestId('nav-permissions').click();
  await page.getByRole('tab', { name: 'Resource', exact: true }).click();
  const clientsRow = page.locator('tr[data-key="clients"]');
  await clientsRow.locator('input[data-action="read"]').check();
  await expect(page.getByText('1 unsaved changes')).toBeVisible();
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Permissions updated (1)')).toBeVisible();

  // I permessi sono riletti all'avvio (e al ritorno sulla finestra): dopo il reload compare la voce Clienti
  await resourcePage.reload();
  await expect(resourcePage.getByTestId('nav-clients')).toBeVisible();
  await resourcePage.getByTestId('nav-clients').click();
  await expect(resourcePage.getByRole('heading', { level: 1, name: 'Clients' })).toBeVisible();
  await expect(resourcePage.getByRole('button', { name: 'New client' })).toHaveCount(0);
  await resourcePage.setViewportSize({ width: 390, height: 844 });
  await resourcePage.getByRole('button', { name: 'Open menu' }).click();
  await expect(resourcePage.getByTestId('nav-clients')).toBeVisible();
  await resourcePage.screenshot({ path: `${SCREENSHOTS}/resource-mobile-menu.png` });
  await context.close();
});
