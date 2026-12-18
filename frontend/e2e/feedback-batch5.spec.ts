import { expect, test } from '@playwright/test';
import { ADMIN, adminApi, createResource, login, SCREENSHOTS } from './helpers.ts';

// Feedback utente (batch 5, voci 28, 33, 39, 40, 47, 48): badge delle tab del progetto, stato progetto dalle revisioni,
// cartelle dei task, copia/incolla di un task tra progetti, codice cliente nell'elenco progetti del cliente e task di
// altri progetti nel planner.
test.beforeEach(async ({ page }) => {
  await login(page, ADMIN.email, ADMIN.password);
});

test('folders with totals, tab badges, revision status and paste into another project', async ({ page, request }) => {
  const call = await adminApi(request);
  const source = await call<{ id: number }>('POST', '/projects', { name: 'B5 Origine' });
  const target = await call<{ id: number }>('POST', '/projects', { name: 'B5 Destinazione' });
  const revA = await call<{ id: number }>('POST', `/projects/${source.id}/revisions`, { code: 'RA' });
  const revB = await call<{ id: number }>('POST', `/projects/${source.id}/revisions`, { code: 'RB' });
  const rootFolder = await call<{ id: number }>('POST', `/projects/${source.id}/folders`, { name: 'Assemblaggio', revision_id: revA.id });
  const subFolder = await call<{ id: number }>('POST', `/projects/${source.id}/folders`, { name: 'Gruppo', parent_id: rootFolder.id });
  const welding = await call<{ id: number }>('POST', `/projects/${source.id}/tasks`, { name: 'Saldatura', planned_hours: 20, folder_id: subFolder.id });
  await call('POST', `/projects/${source.id}/tasks`, { name: 'Taglio', planned_hours: 10, folder_id: rootFolder.id });
  await call('POST', `/projects/${source.id}/tasks`, { name: 'Finito', status: 'completed' });
  await call('POST', `/projects/${source.id}/issues`, { title: 'Segnalazione aperta' });

  await page.goto(`/projects/${source.id}`);

  // Badge: attività aperte (non completate) e segnalazioni attive
  await expect(page.getByTestId('project-tab-count-overview')).toHaveText('2');
  await expect(page.getByTestId('project-tab-count-issues')).toHaveText('1');
  await expect(page.getByTestId('project-tab-count-interventions')).toHaveText('0');

  // Cartella radice: i totali sommano i task della cartella e della sottocartella (20 + 10), senza doppio conteggio
  await expect(page.getByTestId(`folder-totals-${rootFolder.id}`)).toContainText('Plan 30 h');
  await expect(page.getByTestId(`folder-totals-${subFolder.id}`)).toContainText('Plan 20 h');
  await expect(page.getByTestId('project-planned-hours')).toHaveText('30 h');

  // Nuova sottocartella dalla riga della cartella
  await page.getByRole('button', { name: 'Subfolder – Assemblaggio' }).click();
  const folderDialog = page.getByRole('dialog', { name: 'New folder' });
  await folderDialog.getByRole('textbox', { name: 'Folder name' }).fill('Carpenteria');
  await folderDialog.getByRole('button', { name: 'Create' }).click();
  await expect(page.getByText('Carpenteria')).toBeVisible();
  await page.screenshot({ path: `${SCREENSHOTS}/b5-folders.png`, fullPage: true });

  // Copia → memoria; Incolla nella revisione RB del progetto di destinazione (altro progetto) e nel proprio progetto
  await page.getByRole('button', { name: 'Copy task Saldatura' }).click();
  await expect(page.getByTestId('task-clipboard')).toContainText('Saldatura');
  await page.goto(`/projects/${target.id}`);
  await expect(page.getByTestId('task-clipboard')).toContainText('Saldatura');
  await page.getByTestId('task-paste').click();
  await expect(page.getByText('Task pasted')).toBeVisible();
  await expect(page.getByTestId(/^task-row-/)).toHaveCount(1);
  await expect(page.getByTestId(/^task-row-/).first()).toContainText('Saldatura');
  await expect(page.getByTestId('project-planned-hours')).toHaveText('20 h');
  const pasted = await call<{ project_id: number; folder_id: number | null; name: string }[]>('GET', `/projects/${target.id}/tasks`);
  expect(pasted[0]).toMatchObject({ project_id: target.id, folder_id: null, name: 'Saldatura' });

  // Incolla dentro la cartella del progetto di origine
  await page.goto(`/projects/${source.id}`);
  await page.getByTestId(`paste-folder-${rootFolder.id}`).click();
  await expect(page.getByText('Task pasted')).toBeVisible();
  const copies = (await call<{ name: string; folder_id: number | null }[]>('GET', `/projects/${source.id}/tasks`)).filter((task) => task.name.startsWith('Saldatura'));
  expect(copies.map((task) => task.name).sort()).toEqual(['Saldatura', 'Saldatura (copy)'].sort());
  expect(copies.find((task) => task.name === 'Saldatura (copy)')?.folder_id).toBe(rootFolder.id);

  // Stato del progetto dalle revisioni: chiudere tutte le revisioni chiude il progetto, riaprirne una lo riapre
  await expect(page.getByTestId('project-tab-overview')).toBeVisible();
  await page.getByTestId(`revision-toggle-${revA.id}`).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Close revision' }).click();
  await expect(page.getByTestId(`revision-status-${revA.id}`)).toContainText('Closed');
  await expect(page.getByRole('button', { name: 'Close project' })).toHaveCount(0);
  await page.getByTestId(`revision-toggle-${revB.id}`).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Close revision' }).click();
  await expect(page.getByText('All the revisions are closed: the project is read-only.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reopen project' })).toHaveCount(0);
  expect((await call<{ status: string }>('GET', `/projects/${source.id}`)).status).toBe('closed');
  await page.getByTestId(`revision-toggle-${revB.id}`).click();
  await expect(page.getByTestId(`revision-status-${revB.id}`)).toContainText('Open');
  await expect(page.getByText('All the revisions are closed')).toHaveCount(0);
  expect((await call<{ status: string }>('GET', `/projects/${source.id}`)).status).toBe('open');

  // Il dettaglio del task mostra il percorso della cartella
  await page.goto(`/projects/${source.id}/tasks/${welding.id}`);
  await expect(page.getByTestId('task-folder-path')).toHaveText('Assemblaggio / Gruppo');
});

test('client projects list shows the client code', async ({ page, request }) => {
  const call = await adminApi(request);
  const client = await call<{ id: number }>('POST', '/clients', { name: 'Cliente Codice B5' });
  const project = await call<{ id: number }>('POST', '/projects', { name: 'Progetto Codice B5', code: 'B5-001', client_code: 'CLI-7788', client_id: client.id });
  await page.goto(`/clients/${client.id}`);
  await expect(page.getByTestId(`client-project-client-code-${project.id}`)).toHaveText('Client code: CLI-7788');
  // Il test di import/export (subprojects) fallisce se nel dump c'è un codice progetto già in uso: lo si libera
  await call('DELETE', `/projects/${project.id}`);
});

test('planning: the project filter keeps the tasks of other projects visible in neutral colour', async ({ page, request }) => {
  const call = await adminApi(request);
  const resource = await createResource(request, 'Neutra', 'B5');
  const projectA = await call<{ id: number }>('POST', '/projects', { name: 'B5 Piano A' });
  const projectB = await call<{ id: number }>('POST', '/projects', { name: 'B5 Piano B' });
  const taskA = await call<{ id: number }>('POST', `/projects/${projectA.id}/tasks`, { name: 'Task A', planned_hours: 8 });
  const taskB = await call<{ id: number }>('POST', `/projects/${projectB.id}/tasks`, { name: 'Task B', planned_hours: 8 });
  const slotA = await call<{ slot: { id: number } }>('POST', `/tasks/${taskA.id}/slots`, { resource_id: resource.id, start_date: '2027-04-05', end_date: '2027-04-05', allocated_hours: 4 });
  const slotB = await call<{ slot: { id: number } }>('POST', `/tasks/${taskB.id}/slots`, { resource_id: resource.id, start_date: '2027-04-06', end_date: '2027-04-06', allocated_hours: 4 });

  await page.goto(`/planning?view=week&date=2027-04-05&project=${projectA.id}&resources=${resource.id}`);
  await expect(page.getByTestId(`slot-${slotA.slot.id}`)).toBeVisible();
  const other = page.getByTestId(`slot-${slotB.slot.id}`);
  await expect(other).toBeVisible();
  await expect(other).toHaveAttribute('data-neutral', 'true');
  await expect(page.getByTestId(`slot-${slotA.slot.id}`)).not.toHaveAttribute('data-neutral', 'true');
  await expect(other).not.toHaveAttribute('draggable', 'true');
  await expect(page.getByTestId('legend-other-projects')).toBeVisible();
  await page.screenshot({ path: `${SCREENSHOTS}/b5-planning-neutral.png`, fullPage: true });
});
