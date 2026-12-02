import { expect, type APIRequestContext, type Page } from '@playwright/test';

export const ADMIN = { email: 'admin@example.com', password: 'ChangeMe!2026' };
export const SCREENSHOTS = 'e2e/screenshots';

export async function login(page: Page, email: string, password: string): Promise<void> {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: /^(Sign in|Accedi)$/ }).click();
  await expect(page.getByTestId('theme-toggle')).toBeVisible();
  await expect(page).not.toHaveURL(/\/login/);
}

/** Client API autenticato come admin (setup dei dati di contorno, attraverso il proxy del dev server). */
export async function adminApi(request: APIRequestContext) {
  const res = await request.post('/api/v1/auth/login', { data: ADMIN });
  const token = (await res.json()).data.access_token as string;
  const call = async <T>(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, data?: unknown): Promise<T> => {
    const response = await request.fetch(`/api/v1${path}`, { method, data, headers: { Authorization: `Bearer ${token}` } });
    const body = await response.json();
    if (body.error) throw new Error(`${method} ${path}: ${body.error.code} ${body.error.message}`);
    return body.data as T;
  };
  return call;
}

/** Tipo risorsa + risorsa (lun-ven, 8 h) con i permessi del tipo abilitati per l'admin. */
export async function createResource(request: APIRequestContext, firstName: string, lastName: string) {
  const call = await adminApi(request);
  const type = await call<{ id: number; permission_key: string }>('POST', '/resource-types', { name: `Tipo ${firstName} ${lastName}` });
  await call('PUT', '/permissions', {
    permissions: [{ role: 'admin', resource_key: type.permission_key, can_read: true, can_create: true, can_update: true, can_delete: true }],
  });
  return call<{ id: number }>('POST', '/resources', { first_name: firstName, last_name: lastName, resource_type_id: type.id });
}
