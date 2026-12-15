import { expect, test } from '@playwright/test';
import { ADMIN, adminApi, login, SCREENSHOTS } from './helpers.ts';

// Feedback utente (batch 4, voci 22, 23 e 37): dati principali e allegati delle offerte; incolla da applicazioni
// esterne nei campi Markdown.
test.beforeEach(async ({ page }) => {
  await login(page, ADMIN.email, ADMIN.password);
});

test('offers: code, status, execution period, Markdown notes and attachments', async ({ page, request }) => {
  const call = await adminApi(request);
  const project = await call<{ id: number }>('POST', '/projects', { name: 'Progetto Offerte E2E' });
  await page.goto(`/projects/${project.id}/offers`);

  await page.getByTestId('offer-new').click();
  const dialog = page.getByRole('dialog', { name: 'New offer' });
  await dialog.getByTestId('offer-title').fill('Offerta impianto');
  await dialog.getByTestId('offer-code').fill('OFF-2027-014');
  await dialog.getByTestId('offer-status').selectOption('inviata');
  await dialog.getByTestId('offer-start').fill('2027-05-17');
  await dialog.getByTestId('offer-end').fill('2027-05-07');
  await expect(dialog.getByRole('alert')).toContainText('cannot be before the start');
  await expect(dialog.getByRole('button', { name: 'Save' })).toBeDisabled();
  await dialog.getByTestId('offer-end').fill('2027-05-28');

  // Incolla da Excel: la tabella arriva come tabella Markdown
  await dialog.getByTestId('offer-notes').evaluate((field) => {
    const data = new DataTransfer();
    data.setData('text/html', '<table><tr><td>Voce</td><td>Ore</td></tr><tr><td>Posa</td><td>8</td></tr></table>');
    data.setData('text/plain', 'Voce\tOre\nPosa\t8');
    field.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  });
  await expect(dialog.getByTestId('offer-notes')).toHaveValue('| Voce | Ore |\n| --- | --- |\n| Posa | 8 |');
  await dialog.getByRole('button', { name: 'Save' }).click();

  const offer = page.locator('li.record', { hasText: 'Offerta impianto' });
  await expect(offer.getByTestId(/offer-\d+-code/)).toHaveText('OFF-2027-014');
  await expect(offer.getByTestId(/offer-\d+-status/)).toHaveText('Sent');
  await expect(offer.getByTestId(/offer-\d+-period/)).toContainText('2027');
  await expect(offer.locator('.markdown table td', { hasText: 'Posa' })).toBeVisible();

  // Allegato collegato all'offerta e file caricato
  const panel = offer.locator('[data-testid$="-attachments"]');
  await panel.getByTestId('attachment-new').click();
  const attachment = page.getByRole('dialog', { name: 'New attachment' });
  await expect(attachment.getByTestId('attachment-level')).toHaveCount(0);
  await attachment.getByLabel('Title').fill('Preventivo firmato');
  await attachment.getByTestId('attachment-url').fill('https://example.com/preventivo.pdf');
  await attachment.getByRole('button', { name: 'Save' }).click();
  await expect(panel).toContainText('Preventivo firmato');

  await panel.getByTestId('attachment-new').click();
  const upload = page.getByRole('dialog', { name: 'New attachment' });
  await upload.getByLabel('Title').fill('Capitolato');
  await upload.getByTestId('attachment-file').setInputFiles({ name: 'capitolato.txt', mimeType: 'text/plain', buffer: Buffer.from('capitolato') });
  await upload.getByRole('button', { name: 'Save' }).click();
  await expect(panel.locator('tr', { hasText: 'Capitolato' })).toContainText('File kept on the server');
  await page.screenshot({ path: `${SCREENSHOTS}/b4-offer.png`, fullPage: true });

  // Nel tab Allegati del progetto gli allegati dell'offerta indicano l'offerta
  await page.getByTestId('project-tab-attachments').click();
  await expect(page.getByTestId('tab-attachments').locator('tr', { hasText: 'Preventivo firmato' })).toContainText('Offer Offerta impianto');
});

test('pasting from external applications keeps the format in Markdown fields', async ({ page, request }) => {
  const call = await adminApi(request);
  const project = await call<{ id: number }>('POST', '/projects', { name: 'Progetto Incolla E2E' });
  const task = await call<{ id: number }>('POST', `/projects/${project.id}/tasks`, { name: 'Task incolla', planned_hours: 4 });
  await page.goto(`/tasks/${task.id}`);
  await page.getByRole('button', { name: /^Edit/ }).first().click();
  const dialog = page.getByRole('dialog');
  const description = dialog.getByLabel('Description');
  await description.evaluate((field) => {
    const data = new DataTransfer();
    data.setData('text/html', '<h2>Verbale</h2><p>Ciao <b>team</b>, vedi <a href="https://example.com">il link</a></p><ul><li>Uno</li><li>Due</li></ul>');
    data.setData('text/plain', 'Verbale\nCiao team, vedi il link\nUno\nDue');
    field.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  });
  await expect(description).toHaveValue('## Verbale\n\nCiao **team**, vedi [il link](https://example.com)\n\n- Uno\n- Due');
});
