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

// Feedback 50: ordinamento e assegnazione di task e cartelle per trascinamento (e alternativa da tastiera)
test('drag and drop reorders tasks and assigns them to folders and revisions', async ({ page, request }) => {
  const call = await adminApi(request);
  const project = await call<{ id: number }>('POST', '/projects', { name: 'B5 Trascina' });
  const revA = await call<{ id: number }>('POST', `/projects/${project.id}/revisions`, { code: 'DA' });
  const revB = await call<{ id: number }>('POST', `/projects/${project.id}/revisions`, { code: 'DB' });
  const folder = await call<{ id: number }>('POST', `/projects/${project.id}/folders`, { name: 'Cartella DnD', revision_id: revA.id });
  const make = (name: string) => call<{ id: number }>('POST', `/projects/${project.id}/tasks`, { name, revision_id: revA.id, planned_hours: 4 });
  const t1 = await make('Uno');
  const t2 = await make('Due');
  const t3 = await make('Tre');
  const state = async () => (await call<{ id: number; revision_id: number | null; folder_id: number | null; sort_order: number }[]>('GET', `/projects/${project.id}/tasks`));
  const orderOf = async (folderId: number | null) =>
    (await state()).filter((t) => t.folder_id === folderId && t.revision_id === revA.id).sort((a, b) => a.sort_order - b.sort_order || a.id - b.id).map((t) => t.id);

  await page.goto(`/projects/${project.id}`);
  await expect(page.getByTestId('tree-drag-hint')).toBeVisible();

  // Tre prima di Uno (metà superiore della riga di Uno)
  await page.getByTestId(`task-row-${t3.id}`).dragTo(page.getByTestId(`task-row-${t1.id}`), { targetPosition: { x: 200, y: 4 } });
  await expect.poll(() => orderOf(null)).toEqual([t3.id, t1.id, t2.id]);
  await expect(page.getByTestId(/^task-row-/).first()).toHaveAttribute('data-testid', `task-row-${t3.id}`);

  // Tre dopo Due (metà inferiore)
  await page.getByTestId(`task-row-${t3.id}`).dragTo(page.getByTestId(`task-row-${t2.id}`), { targetPosition: { x: 200, y: 60 } });
  await expect.poll(() => orderOf(null)).toEqual([t1.id, t2.id, t3.id]);

  // Due dentro la cartella: il totale della cartella sale e il task esce dalla radice
  await page.getByTestId(`task-row-${t2.id}`).dragTo(page.getByTestId(`folder-row-${folder.id}`));
  await expect.poll(() => orderOf(folder.id)).toEqual([t2.id]);
  await expect(page.getByTestId(`folder-totals-${folder.id}`)).toContainText('Plan 4 h');

  // La cartella (con il suo task) sull'intestazione dell'altra revisione: cambia revisione insieme al contenuto
  await page.getByTestId(`folder-row-${folder.id}`).dragTo(page.getByTestId(`revision-drop-${revB.id}`));
  await expect.poll(async () => (await state()).find((t) => t.id === t2.id)?.revision_id).toBe(revB.id);
  expect((await call<{ id: number; revision_id: number | null }[]>('GET', `/projects/${project.id}/folders`)).find((f) => f.id === folder.id)?.revision_id).toBe(revB.id);

  // Task sull'intestazione di una revisione: radice di quella revisione, fuori da qualsiasi cartella
  await page.getByTestId(`task-row-${t1.id}`).dragTo(page.getByTestId(`revision-drop-${revB.id}`));
  await expect.poll(async () => (await state()).find((t) => t.id === t1.id)).toMatchObject({ revision_id: revB.id, folder_id: null });
  await page.screenshot({ path: `${SCREENSHOTS}/b5-dnd.png`, fullPage: true });

  // Alternativa da tastiera: «Sposta in…» e frecce
  await page.getByTestId(`task-move-${t3.id}`).click();
  const dialog = page.getByRole('dialog', { name: 'Move task' });
  await dialog.locator('select[name="move-revision"]').selectOption(String(revB.id));
  await dialog.locator('select[name="move-folder"]').selectOption({ label: 'Cartella DnD' });
  await dialog.getByRole('button', { name: 'Move to…' }).click();
  await expect.poll(async () => (await state()).find((t) => t.id === t3.id)).toMatchObject({ revision_id: revB.id, folder_id: folder.id });
  await expect.poll(() => call<{ id: number; folder_id: number | null; sort_order: number }[]>('GET', `/projects/${project.id}/tasks`).then((ts) => ts.filter((t) => t.folder_id === folder.id).sort((a, b) => a.sort_order - b.sort_order).map((t) => t.id))).toEqual([t2.id, t3.id]);
  await page.getByRole('button', { name: 'Move Tre up' }).click();
  await expect.poll(() => call<{ id: number; folder_id: number | null; sort_order: number }[]>('GET', `/projects/${project.id}/tasks`).then((ts) => ts.filter((t) => t.folder_id === folder.id).sort((a, b) => a.sort_order - b.sort_order).map((t) => t.id))).toEqual([t3.id, t2.id]);

  // Progetto chiuso (tutte le revisioni chiuse): niente trascinamento
  await call('PUT', `/projects/${project.id}/revisions/${revA.id}`, { status: 'closed' });
  await call('PUT', `/projects/${project.id}/revisions/${revB.id}`, { status: 'closed' });
  await page.reload();
  await expect(page.getByTestId(`task-row-${t1.id}`)).toBeVisible();
  await expect(page.getByTestId(`task-row-${t1.id}`)).not.toHaveAttribute('draggable', 'true');
  await expect(page.getByTestId('tree-drag-hint')).toHaveCount(0);
});

// Feedback 31 e 32: ricerca per parole chiave nel pannello dei task e filtro progetti arricchito in /planning
test('planning: project filter shows client, codes and unassigned count; task search takes several keywords', async ({ page, request }) => {
  const call = await adminApi(request);
  const client = await call<{ id: number }>('POST', '/clients', { name: 'Fratelli Perrò S.r.l.' });
  const project = await call<{ id: number }>('POST', '/projects', { name: 'Linea Verniciatura', code: 'B5S-01', client_code: 'CLI-4242', client_id: client.id });
  const other = await call<{ id: number }>('POST', '/projects', { name: 'Altro Progetto Ricerca', code: 'B5S-02' });
  await call('POST', `/projects/${project.id}/tasks`, { name: 'Saldatura telaio', planned_hours: 8, description: 'Giunti della città' });
  await call('POST', `/projects/${project.id}/tasks`, { name: 'Collaudo finale', planned_hours: 4 });
  const done = await call<{ id: number }>('POST', `/projects/${project.id}/tasks`, { name: 'Task già assegnato', planned_hours: 4 });
  await call('POST', `/projects/${other.id}/tasks`, { name: 'Montaggio quadro', planned_hours: 6 });
  const resource = await createResource(request, 'Ricerca', 'B5');
  await call('POST', `/tasks/${done.id}/slots`, { resource_id: resource.id, start_date: '2027-05-03', end_date: '2027-05-03', allocated_hours: 4 });

  await page.goto('/planning?view=week&date=2027-05-03');
  // Filtro progetti: codice, nome, cliente, codice cliente e task ancora da assegnare (2 su 3 nel primo progetto)
  const option = page.locator('select option', { hasText: 'B5S-01' });
  await expect(option).toHaveText('B5S-01 · Linea Verniciatura — Fratelli Perrò S.r.l. · Client code: CLI-4242 · 2 to assign');
  await expect(page.locator('select option', { hasText: 'B5S-02' })).toHaveText('B5S-02 · Altro Progetto Ricerca · 1 to assign');

  // Ricerca: più parole chiave, senza maiuscole/accenti, anche su progetto, codici e cliente
  const search = page.getByTestId('task-panel-search');
  await expect(page.getByTestId(/^task-card-\d+$/)).not.toHaveCount(0);
  await search.fill('PERRO verniciatura');
  await expect(page.locator('.task-card', { hasText: 'Saldatura telaio' })).toBeVisible();
  await expect(page.locator('.task-card', { hasText: 'Collaudo finale' })).toBeVisible();
  await expect(page.locator('.task-card', { hasText: 'Montaggio quadro' })).toHaveCount(0);
  await search.fill('cli-4242 saldatura');
  await expect(page.locator('.task-card')).toHaveCount(1);
  await search.fill('CITTA giunti');
  await expect(page.locator('.task-card', { hasText: 'Saldatura telaio' })).toBeVisible();
  await search.fill('saldatura quadro');
  await expect(page.getByText('No task matches the search.')).toBeVisible();
  await search.fill('');
  await page.getByRole('combobox', { name: 'Projects' }).selectOption(String(project.id));
  await expect(page.locator('.task-card')).toHaveCount(2);
  await expect(page.getByTestId(/^task-card-client-/).first()).toHaveText('— Fratelli Perrò S.r.l.');
  await page.screenshot({ path: `${SCREENSHOTS}/b5-planning-filters.png`, fullPage: true });
  // L'import JSON di subprojects.spec fallisce se nel dump ci sono codici progetto già usati: si liberano
  await call('DELETE', `/projects/${project.id}`);
  await call('DELETE', `/projects/${other.id}`);
});
