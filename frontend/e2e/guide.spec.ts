import { expect, test, type Page } from '@playwright/test';
import { ADMIN, login, SCREENSHOTS } from './helpers.ts';

// La guida è statica (Markdown nel bundle): nessun dato da preparare, il test è deterministico.
async function startInItalian(page: Page) {
  await page.addInitScript(() => {
    if (!localStorage.getItem('pjplan.lang')) localStorage.setItem('pjplan.lang', 'it');
  });
  await login(page, ADMIN.email, ADMIN.password);
}

test.describe('user guide', () => {
  test('opens from the header in Italian, searches, follows the language switch and the table of contents', async ({ page, context }) => {
    await startInItalian(page);
    await page.getByTestId('guide-link').click();
    await expect(page).toHaveURL(/\/guide$/);
    await expect(page.getByRole('heading', { name: 'Guida utente', level: 1 })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Avvio rapido', level: 2 })).toBeVisible();
    await expect(page.getByTestId('guide-toc').getByRole('link', { name: 'Pianificazione a slot' })).toBeVisible();
    await page.screenshot({ path: `${SCREENSHOTS}/guide-it-light.png` });

    // Ricerca: un codice presente in una sola sezione la isola e ne evidenzia le occorrenze
    await page.getByTestId('guide-search').fill('CAPACITY_EXCEEDED');
    await expect(page.getByTestId('guide-results')).toContainText('Sezioni trovate: 1');
    await expect(page.getByRole('heading', { name: 'Pianificazione a slot', level: 2 })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Avvio rapido', level: 2 })).toHaveCount(0);
    await expect(page.getByTestId('guide-content').locator('mark').first()).toHaveText('CAPACITY_EXCEEDED');
    await page.screenshot({ path: `${SCREENSHOTS}/guide-it-search.png` });
    await page.getByTestId('guide-search').fill('qqqqzzzz');
    await expect(page.getByTestId('guide-results')).toContainText('Nessuna sezione corrisponde');
    await page.screenshot({ path: `${SCREENSHOTS}/guide-it-search-empty.png` });
    await page.getByRole('button', { name: 'Cancella la ricerca' }).click();
    await expect(page.getByRole('heading', { name: 'Avvio rapido', level: 2 })).toBeVisible();

    // Indice: il collegamento porta alla sezione (ancora nell'indirizzo) senza aprire nuove schede
    await page.getByTestId('guide-toc').getByRole('link', { name: 'Interruzioni del lavoro' }).click();
    await expect(page).toHaveURL(/\/guide#interruptions$/);
    await expect(page.getByRole('heading', { name: 'Interruzioni del lavoro', level: 2 })).toBeInViewport();
    await expect(page.getByRole('heading', { name: 'Il principio', level: 3 })).toBeVisible();
    await page.screenshot({ path: `${SCREENSHOTS}/guide-it-interruptions.png` });

    // Cambio lingua: stessa sezione, testo inglese, stessa ancora
    await page.getByRole('button', { name: 'EN', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'User guide', level: 1 })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Work interruptions', level: 2 })).toBeInViewport();
    await expect(page).toHaveURL(/\/guide#interruptions$/);
    await page.getByTestId('guide-toc').getByRole('link', { name: 'Glossary' }).click();
    await expect(page).toHaveURL(/\/guide#glossary$/);
    await expect(page.getByRole('heading', { name: 'Glossary', level: 2 })).toBeInViewport();

    // Collegamenti incrociati nel testo: restano nella stessa scheda
    await page.getByTestId('guide-toc').getByRole('link', { name: 'Quick start' }).click();
    await page.locator('[data-section="quick-start"] a[href="#interruptions"]').first().click();
    await expect(page).toHaveURL(/\/guide#interruptions$/);
    expect(context.pages()).toHaveLength(1);
    await expect(page.getByRole('heading', { name: 'Work interruptions', level: 2 })).toBeInViewport();

    // Tema scuro
    await page.getByTestId('theme-toggle').click();
    await page.screenshot({ path: `${SCREENSHOTS}/guide-en-dark.png` });
    await page.getByTestId('theme-toggle').click();
    await page.getByRole('button', { name: 'IT', exact: true }).click();
  });

  test('opens a deep link directly and offers a print layout without the application chrome', async ({ page }) => {
    await startInItalian(page);
    await page.goto('/guide#slot-planning-conflicts');
    await expect(page.getByRole('heading', { name: 'Conflitti, avvisi ed errori bloccanti', level: 3 })).toBeInViewport();
    await page.emulateMedia({ media: 'print' });
    await expect(page.locator('.app-header')).toBeHidden();
    await expect(page.locator('.guide-side')).toBeHidden();
    await expect(page.getByRole('heading', { name: 'Avvio rapido', level: 2 })).toBeVisible();
    await page.screenshot({ path: `${SCREENSHOTS}/guide-it-print.png` });
    await page.emulateMedia({ media: 'screen' });
  });

  test.describe('on a phone', () => {
    test.use({ viewport: { width: 390, height: 844 } });

    test('stays within the screen and collapses the table of contents', async ({ page }) => {
      await startInItalian(page);
      await page.goto('/guide');
      await expect(page.getByRole('heading', { name: 'Avvio rapido', level: 2 })).toBeVisible();
      await expect(page.getByTestId('guide-toc')).toBeHidden();
      await page.screenshot({ path: `${SCREENSHOTS}/guide-it-mobile.png` });
      await page.getByRole('button', { name: 'Indice' }).click();
      await expect(page.getByTestId('guide-toc')).toBeVisible();
      await page.getByTestId('guide-toc').getByRole('link', { name: 'Ruoli e permessi' }).click();
      await expect(page).toHaveURL(/\/guide#roles-permissions$/);
      await expect(page.getByTestId('guide-toc')).toBeHidden();
      await expect(page.getByRole('heading', { name: 'Ruoli e permessi', level: 2 })).toBeInViewport();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow).toBeLessThanOrEqual(1);
      await page.screenshot({ path: `${SCREENSHOTS}/guide-it-mobile-section.png` });
    });
  });
});
