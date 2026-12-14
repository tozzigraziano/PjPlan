import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { ADMIN, adminApi, login, SCREENSHOTS } from './helpers.ts';

// Fase 5 (sotto-moduli, commenti con @menzioni, notifiche real-time, report/export, import/export JSON).
// Lo stack e2e parte da zero; questo file gira dopo gli altri perché l'import JSON duplica i dati del progetto.
test.describe.configure({ mode: 'serial' });

const PROJECT = 'Progetto Archivi E2E';
const MENTIONED = { email: 'menzionato.e2e@example.com', password: 'Menzione!2027' };

let projectId: number;
let adminId: number;
let taskId: number;

test.beforeAll(async ({ request }) => {
  const call = await adminApi(request);
  adminId = (await call<{ id: number }>('GET', '/auth/me')).id;
  await call('POST', '/users', { email: MENTIONED.email, password: MENTIONED.password, role: 'project_manager' });
  projectId = (await call<{ id: number }>('POST', '/projects', { name: PROJECT, project_manager_id: adminId })).id;
  taskId = (await call<{ id: number }>('POST', `/projects/${projectId}/tasks`, { name: 'Task con commenti', planned_hours: 4 })).id;
});

test('records an intervention and an issue, then creates a task from the issue', async ({ page }) => {
  await login(page, ADMIN.email, ADMIN.password);
  await page.goto(`/projects/${projectId}/interventions`);
  await expect(page.getByRole('tab', { name: 'Interventions', selected: true })).toBeVisible();

  await page.getByTestId('intervention-new').click();
  const interventionDialog = page.getByRole('dialog', { name: 'New intervention' });
  await interventionDialog.getByLabel('Date', { exact: true }).fill('2027-03-02');
  await interventionDialog.getByLabel('Hours', { exact: true }).fill('3.5');
  await interventionDialog.getByLabel('Description', { exact: true }).fill('Sostituzione cuscinetto');
  await interventionDialog.getByRole('button', { name: 'Save' }).click();
  const interventions = page.getByTestId('tab-interventions');
  await expect(interventions).toContainText('Sostituzione cuscinetto');
  await expect(interventions).toContainText('3.5 h');
  await expect(interventions).toContainText('Total intervention hours: 3.5 h');

  await page.getByTestId('project-tab-issues').click();
  await expect(page).toHaveURL(new RegExp(`/projects/${projectId}/issues$`));
  await page.getByTestId('issue-new').click();
  const issueDialog = page.getByRole('dialog', { name: 'New issue' });
  await issueDialog.getByLabel('Title', { exact: true }).fill('Perdita olio dal riduttore');
  await issueDialog.getByLabel('Severity').selectOption({ label: 'High' });
  await issueDialog.getByLabel('Description', { exact: true }).fill('**Urgente**: il cliente segnala una perdita.');
  await issueDialog.getByRole('button', { name: 'Save' }).click();
  const issue = page.locator('li.record', { hasText: 'Perdita olio dal riduttore' });
  await expect(issue.locator('.markdown strong')).toHaveText('Urgente');
  await expect(issue).toContainText('High');

  await issue.getByRole('button', { name: 'Create task from issue' }).click();
  const taskDialog = page.getByRole('dialog', { name: 'Create task from issue' });
  await taskDialog.getByLabel('Planned hours').fill('6');
  await taskDialog.getByRole('button', { name: 'Save' }).click();
  const link = issue.getByRole('link', { name: /Perdita olio dal riduttore/ });
  await expect(link).toBeVisible();
  await expect(issue.getByRole('button', { name: 'Create task from issue' })).toHaveCount(0);

  await link.click();
  await expect(page).toHaveURL(new RegExp(`/projects/${projectId}/tasks/\\d+$`));
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Perdita olio dal riduttore');
  await expect(page.getByTestId('kpi-planned')).toHaveText('6 h');
  // La descrizione del task è Markdown renderizzato (e sanificato)
  await expect(page.locator('.markdown strong', { hasText: 'Urgente' })).toBeVisible();
  await page.screenshot({ path: `${SCREENSHOTS}/p5-task-markdown.png`, fullPage: true });
});

test('a comment with @mention updates the mentioned user\'s bell in real time', async ({ page, browser }) => {
  const mentionedContext = await browser.newContext();
  const other = await mentionedContext.newPage();
  const socketReady = new Promise<void>((resolve) => {
    other.on('websocket', (socket) => {
      socket.on('framereceived', (frame) => {
        if (String(frame.payload).includes('"ready"')) resolve();
      });
    });
  });
  await login(other, MENTIONED.email, MENTIONED.password);
  await socketReady;
  await expect(other.getByTestId('notification-bell')).toBeVisible();
  await expect(other.getByTestId('notification-badge')).toHaveCount(0);
  // Permessi: il project manager non ha import_export né la voce di menu corrispondente
  await expect(other.getByTestId('nav-data')).toHaveCount(0);

  await login(page, ADMIN.email, ADMIN.password);
  await page.goto(`/projects/${projectId}/tasks/${taskId}`);
  const box = page.getByLabel('New comment');
  // Autocompletamento: "@menz" propone l'utente; Invio inserisce la parte locale dell'email
  await box.pressSequentially('Ciao @menz');
  await expect(page.getByRole('option', { name: /menzionato\.e2e/ })).toBeVisible();
  await box.press('Enter');
  await expect(box).toHaveValue('Ciao @menzionato.e2e ');
  // Il cursore viene riportato dopo la menzione al frame successivo (requestAnimationFrame): attendilo prima di scrivere ancora
  await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));
  await box.pressSequentially('puoi verificare il cablaggio?');
  await page.getByTestId('comment-submit').click();
  await expect(page.locator('mark.mention-resolved')).toHaveText('@menzionato.e2e');

  // Real time: il badge e il toast compaiono senza ricaricare la pagina
  await expect(other.getByTestId('notification-badge')).toHaveText('1');
  await expect(other.locator('.toast')).toContainText('mentioned you in a comment on the task "Task con commenti"');
  await other.getByTestId('notification-bell').click();
  const panel = other.getByTestId('notification-panel');
  await expect(panel).toContainText('admin@example.com mentioned you in a comment on the task "Task con commenti"');
  await other.screenshot({ path: `${SCREENSHOTS}/p5-notification-panel.png` });
  await panel.getByTestId('notification-item').first().click();
  await expect(other).toHaveURL(new RegExp(`/projects/${projectId}/tasks/${taskId}$`));
  await expect(other.getByTestId('notification-badge')).toHaveCount(0);

  // Risposta con menzione dell'admin: ora è il suo badge ad aggiornarsi
  await expect(other.getByTestId('task-comments')).toContainText('puoi verificare il cablaggio?');
  await other.getByLabel('New comment').fill('Grazie @admin, verifico.');
  await other.getByTestId('comment-submit').click();
  await expect(page.getByTestId('notification-badge')).toHaveText('1');

  // Il commento si può modificare ed eliminare dal suo autore
  const own = page.locator('li.comment').first();
  await expect(own).toContainText('puoi verificare il cablaggio?');
  await own.getByRole('button', { name: 'Edit comment' }).click();
  await own.getByRole('textbox').fill('Ciao @menzionato.e2e, testo corretto');
  await own.getByRole('button', { name: 'Save' }).click();
  await expect(own).toContainText('testo corretto');
  await expect(own).toContainText('edited');
  await mentionedContext.close();
});

test('project report: PDF and Markdown downloads, email preparation with clipboard and mailto', async ({ page }) => {
  await login(page, ADMIN.email, ADMIN.password);
  await page.goto(`/projects/${projectId}/report`);
  const panel = page.getByTestId('report-panel');
  await expect(panel).toBeVisible();

  const pdfResponse = page.waitForResponse((response) => response.url().includes(`/projects/${projectId}/export/pdf`));
  const [pdf] = await Promise.all([page.waitForEvent('download'), panel.getByTestId('report-pdf').click()]);
  expect((await pdfResponse).headers()['content-type']).toContain('application/pdf');
  expect(pdf.suggestedFilename()).toMatch(/^project-\d+\.pdf$/);
  const bytes = await readFile(await pdf.path());
  expect(bytes.subarray(0, 5).toString('latin1')).toBe('%PDF-');

  const [markdown] = await Promise.all([page.waitForEvent('download'), panel.getByTestId('report-markdown').click()]);
  expect(markdown.suggestedFilename()).toMatch(/\.md$/);
  expect((await readFile(await markdown.path(), 'utf8')).startsWith('# ')).toBe(true);

  // Email: appunti e window.open sostituiti da stub per leggere ciò che l'app produce
  await page.evaluate(() => {
    const w = window as unknown as { __opened: string[]; __clip: Record<string, string> };
    w.__opened = [];
    w.__clip = {};
    window.open = ((url: string) => {
      w.__opened.push(String(url));
      return null;
    }) as typeof window.open;
    Object.defineProperty(navigator.clipboard, 'write', {
      configurable: true,
      value: async (items: ClipboardItem[]) => {
        for (const type of items[0].types) w.__clip[type] = await (await items[0].getType(type)).text();
      },
    });
  });
  await panel.getByLabel('Comments').uncheck();
  await panel.getByLabel('Attached documents').uncheck();
  await panel.getByLabel('Report language').selectOption('it');
  const emailRequest = page.waitForRequest((request) => request.url().includes('/export/email'));
  await panel.getByTestId('report-email').click();
  const query = new URL((await emailRequest).url()).searchParams;
  expect(query.get('sections')).toBe('hours,tasks,assignments');
  expect(query.get('lang')).toBe('it');

  const note = page.getByTestId('report-email-note');
  await expect(note).toContainText('copied to the clipboard');
  await expect(note).toContainText('paste it into the message body');
  const result = await page.evaluate(() => {
    const w = window as unknown as { __opened: string[]; __clip: Record<string, string> };
    return { opened: w.__opened, clip: w.__clip };
  });
  expect(result.opened).toHaveLength(1);
  expect(result.opened[0]).toMatch(/^mailto:admin@example\.com\?subject=/);
  expect(decodeURIComponent(result.opened[0])).toContain(PROJECT);
  expect(result.clip['text/html']).toContain(PROJECT);
  expect(result.clip['text/html']).toContain('<');
  expect(result.clip['text/plain']).toContain(PROJECT);
  await page.screenshot({ path: `${SCREENSHOTS}/p5-report-panel.png`, fullPage: true });

  // Nessun contenuto selezionato: le azioni sono disabilitate
  for (const label of ['Hours (planned, logged, remaining)', 'Tasks', 'Assignments']) await panel.getByLabel(label).uncheck();
  await expect(panel.getByTestId('report-pdf')).toBeDisabled();
  await expect(panel).toContainText('Select at least one content.');
});

test('exports the archive as JSON, imports it back and rejects an invalid file', async ({ page }, testInfo) => {
  await login(page, ADMIN.email, ADMIN.password);
  await page.getByTestId('nav-data').click();
  await expect(page).toHaveURL(/\/admin\/data$/);
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('data-export-button').click()]);
  expect(download.suggestedFilename()).toMatch(/^pjplan-export-\d{4}-\d{2}-\d{2}\.json$/);
  const file = testInfo.outputPath('export.json');
  await download.saveAs(file);
  const dump = JSON.parse(await readFile(file, 'utf8')) as { format: string; projects: { name: string }[] };
  expect(dump.format).toBe('pjplan-export');
  expect(dump.projects.some((project) => project.name === PROJECT)).toBe(true);

  await page.getByTestId('import-file').setInputFiles(file);
  await expect(page.getByTestId('import-preview')).toContainText('Projects');
  await page.getByTestId('import-run').click();
  const confirm = page.getByRole('dialog', { name: 'Confirm the import?' });
  await expect(confirm).toContainText('the data will be duplicated');
  await confirm.getByRole('button', { name: 'Import' }).click();
  const result = page.getByTestId('import-result');
  await expect(result).toContainText('Import completed');
  await expect(result).toContainText('Projects');
  await page.screenshot({ path: `${SCREENSHOTS}/p5-import-export.png`, fullPage: true });

  await page.getByTestId('import-file').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{oops') });
  await expect(page.getByTestId('import-file-error')).toHaveText('The file is not valid JSON.');
  await expect(page.getByTestId('import-run')).toHaveCount(0);
});

async function openTab(page: Page, id: string, shot: string) {
  await page.getByTestId(`project-tab-${id}`).click();
  await expect(page.getByTestId(`tab-${id}`)).toBeVisible();
  await page.screenshot({ path: `${SCREENSHOTS}/${shot}.png`, fullPage: true });
}

test('remaining project sections work and screens render in light, dark and mobile layouts', async ({ page, request }) => {
  const call = await adminApi(request);
  // Il progetto importato ha lo stesso nome: si lavora sull'originale
  await call('POST', `/projects/${projectId}/attachments`, { title: 'Disegno quotato', file_name: 'quote.pdf', file_url: 'https://example.com/quote.pdf', notes: 'Rev. B' });
  await call('POST', `/projects/${projectId}/attachments`, { title: 'Verbale firmato', file_url: '\\\\server\\progetti\\verbale.pdf', task_id: taskId });

  await login(page, ADMIN.email, ADMIN.password);
  await page.goto(`/projects/${projectId}/attachments`);
  const attachments = page.getByTestId('tab-attachments');
  await expect(attachments).toContainText('You can choose a file from your computer');
  await expect(attachments.getByRole('link', { name: 'https://example.com/quote.pdf' })).toHaveAttribute('rel', 'noopener noreferrer');
  await expect(attachments.locator('code')).toHaveText('\\\\server\\progetti\\verbale.pdf');
  await page.screenshot({ path: `${SCREENSHOTS}/p5-attachments.png`, fullPage: true });

  // Offerta con righe, totali e copia
  await page.getByTestId('project-tab-offers').click();
  await page.getByTestId('offer-new').click();
  await page.getByRole('dialog', { name: 'New offer' }).getByLabel('Title').fill('Offerta A');
  await page.getByRole('dialog', { name: 'New offer' }).getByRole('button', { name: 'Save' }).click();
  const offer = page.locator('li.record', { hasText: 'Offerta A' });
  for (const [phase, hours, cost] of [['Progettazione', '10', '50'], ['Montaggio', '2.5', '40']]) {
    await offer.getByRole('button', { name: 'New line' }).click();
    const dialog = page.getByRole('dialog', { name: 'New line' });
    await dialog.getByLabel('Phase').fill(phase);
    await dialog.getByLabel('Estimated hours').fill(hours);
    await dialog.getByLabel('Unit cost').fill(cost);
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect(offer).toContainText(phase);
  }
  await expect(offer.locator('tfoot')).toContainText('12.5');
  await expect(offer.locator('tfoot')).toContainText('600.00');
  await offer.getByRole('button', { name: 'Copy offer Offerta A' }).click();
  await expect(page.locator('li.record', { hasText: 'Offerta A (copy)' })).toContainText('600.00');
  await page.screenshot({ path: `${SCREENSHOTS}/p5-offers.png`, fullPage: true });

  // Riunione con minute Markdown e partecipanti, aggiornamento di progetto
  await page.getByTestId('project-tab-meetings').click();
  await page.getByTestId('meeting-new').click();
  const meetingDialog = page.getByRole('dialog', { name: 'New meeting' });
  await meetingDialog.getByLabel('Title', { exact: true }).fill('Kick-off');
  await meetingDialog.getByLabel('Minutes / decisions').fill('## Decisioni\n\n- Avvio **lunedì**\n- <script>alert(1)</script>Budget approvato');
  await meetingDialog.getByRole('button', { name: 'Save' }).click();
  const meeting = page.locator('li.record', { hasText: 'Kick-off' });
  await expect(meeting.locator('.markdown h2')).toHaveText('Decisioni');
  await expect(meeting.locator('.markdown script')).toHaveCount(0);
  await page.screenshot({ path: `${SCREENSHOTS}/p5-meetings.png`, fullPage: true });

  await page.getByTestId('project-tab-updates').click();
  await page.getByTestId('update-new').click();
  const updateDialog = page.getByRole('dialog', { name: 'New update' });
  await updateDialog.getByLabel('Title').fill('Avanzamento settimana 9');
  await updateDialog.getByLabel('Content').fill('Completato il **60%** del montaggio.');
  await updateDialog.getByRole('button', { name: 'Save' }).click();
  await expect(page.locator('li.record', { hasText: 'Avanzamento settimana 9' }).locator('.markdown strong')).toHaveText('60%');
  await openTab(page, 'comments', 'p5-comments');
  await expect(page.getByTestId('tab-comments')).toContainText('Task con commenti');

  // Schermate chiave in tema scuro e a 390 px (con il pannello notifiche)
  await page.goto(`/projects/${projectId}/issues`);
  await page.getByTestId('theme-toggle').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.getByTestId('notification-bell').click();
  await expect(page.getByTestId('notification-panel')).toContainText('mentioned you');
  await page.screenshot({ path: `${SCREENSHOTS}/p5-dark-notifications.png` });
  await page.keyboard.press('Escape');
  await page.screenshot({ path: `${SCREENSHOTS}/p5-dark-issues.png`, fullPage: true });
  await page.goto(`/projects/${projectId}/report`);
  await expect(page.getByTestId('report-panel')).toBeVisible();
  await page.screenshot({ path: `${SCREENSHOTS}/p5-dark-report.png`, fullPage: true });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/projects/${projectId}/issues`);
  await expect(page.getByTestId('tab-issues')).toBeVisible();
  await page.screenshot({ path: `${SCREENSHOTS}/p5-mobile-issues.png`, fullPage: true });
  await page.getByTestId('notification-bell').click();
  await expect(page.getByTestId('notification-panel')).toBeVisible();
  await page.screenshot({ path: `${SCREENSHOTS}/p5-mobile-notifications.png` });
  await page.keyboard.press('Escape');
  await page.goto(`/projects/${projectId}/report`);
  await expect(page.getByTestId('report-panel')).toBeVisible();
  await page.screenshot({ path: `${SCREENSHOTS}/p5-mobile-report.png`, fullPage: true });
  await page.goto(`/projects/${projectId}/offers`);
  await expect(page.getByTestId('tab-offers')).toBeVisible();
  await page.screenshot({ path: `${SCREENSHOTS}/p5-mobile-offers.png`, fullPage: true });
  await page.getByTestId('theme-toggle').click();
});
