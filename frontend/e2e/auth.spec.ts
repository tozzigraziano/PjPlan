import { expect, test } from '@playwright/test';
import { ADMIN, adminApi, login, SCREENSHOTS } from './helpers.ts';

test.describe('authentication, theme and language', () => {
  test('rejects wrong credentials with a generic message', async ({ page }) => {
    await page.goto('/projects');
    await expect(page).toHaveURL(/\/login/);
    await page.getByLabel('Email').fill(ADMIN.email);
    await page.getByLabel('Password', { exact: true }).fill('wrong-password');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByTestId('login-error')).toHaveText('Invalid email or password.');
  });

  test('shows the lock message with the retry time after repeated failures (429)', async ({ page, request }) => {
    const call = await adminApi(request);
    const email = 'lock.e2e@example.com';
    await call('POST', '/users', { email, password: 'Lockout!2027', role: 'project_manager' });
    await page.goto('/login');
    await page.getByLabel('Email').fill(email);
    for (let attempt = 0; attempt < 5; attempt++) {
      await page.getByLabel('Password', { exact: true }).fill(`wrong-${attempt}`);
      await page.getByRole('button', { name: 'Sign in' }).click();
      await expect(page.getByTestId('login-error')).toHaveText('Invalid email or password.');
    }
    // Anche con la password corretta l'account resta bloccato: il backend risponde 429 con Retry-After
    await page.getByLabel('Password', { exact: true }).fill('Lockout!2027');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByTestId('login-error')).toHaveText('Too many failed attempts: account locked. Try again in 15 min.');
  });

  test('logs in as the seeded admin, keeps the session on reload and logs out', async ({ page }) => {
    await login(page, ADMIN.email, ADMIN.password);
    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByRole('banner')).toContainText(ADMIN.email);
    for (const id of ['planning', 'projects', 'clients', 'resources', 'users', 'permissions', 'resource-types']) {
      await expect(page.getByTestId(`nav-${id}`)).toBeVisible();
    }
    // Il token di accesso è solo in memoria: il reload ripristina la sessione tramite il cookie di refresh
    await page.reload();
    await expect(page.getByRole('banner')).toContainText(ADMIN.email);
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/login/);
    await page.goto('/projects');
    await expect(page).toHaveURL(/\/login/);
  });

  test('switches theme and language, persisting both', async ({ page }) => {
    await login(page, ADMIN.email, ADMIN.password);
    const html = page.locator('html');
    const initialTheme = await html.getAttribute('data-theme');
    await page.getByTestId('theme-toggle').click();
    const toggled = initialTheme === 'dark' ? 'light' : 'dark';
    await expect(html).toHaveAttribute('data-theme', toggled);

    await expect(page.getByTestId('nav-projects')).toHaveText('Projects');
    await page.getByRole('button', { name: 'IT', exact: true }).click();
    await expect(page.getByTestId('nav-projects')).toHaveText('Progetti');
    await expect(html).toHaveAttribute('lang', 'it');

    await page.reload();
    await expect(html).toHaveAttribute('data-theme', toggled);
    await expect(page.getByTestId('nav-projects')).toHaveText('Progetti');
    await expect(page.getByText('Caricamento…')).toHaveCount(0);
    await page.screenshot({ path: `${SCREENSHOTS}/projects-${toggled}-it.png` });

    await page.getByRole('button', { name: 'EN', exact: true }).click();
    await expect(page.getByTestId('nav-projects')).toHaveText('Projects');
    await page.getByTestId('theme-toggle').click();
    await expect(html).toHaveAttribute('data-theme', initialTheme ?? 'light');
  });
});
