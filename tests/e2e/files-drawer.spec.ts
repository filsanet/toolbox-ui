import { writeFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { pdfFile } from './helpers';

const drawer = (page: Page) => page.locator('#files-drawer');
const openFiles = async (page: Page) => {
  const toggle = page.getByRole('button', { name: 'Files', exact: true });
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
  await expect(drawer(page).getByRole('tab', { name: /My files/ })).toBeVisible();
};

test('a file dropped on one tool can be picked for another', async ({ page }) => {
  await page.goto('/en/pdf/save-pages/');
  await page.locator('[data-file-input]').setInputFiles(await pdfFile('quarterly.pdf', 4));
  await expect(page.locator('[data-grid] canvas')).toHaveCount(4);

  await openFiles(page);
  await expect(drawer(page).getByRole('heading', { name: 'Usable in PDF Save pages' })).toBeVisible();
  await expect(drawer(page).locator('[data-name]')).toHaveText(['quarterly.pdf']);

  // The drawer stays open on the next page.
  await page.goto('/en/pdf/split/');
  await expect(drawer(page).getByRole('heading', { name: 'Usable in PDF Split' })).toBeVisible();
  const use = drawer(page).locator('[data-use]');
  await expect(use).toBeDisabled();
  await drawer(page).getByRole('checkbox', { name: 'Select quarterly.pdf' }).check();
  await expect(use).toHaveText('Open in PDF Split');
  await use.click();
  await expect(page.locator('[data-grid] canvas')).toHaveCount(4);
  // Not stored twice.
  await expect(drawer(page).locator('[data-name]')).toHaveCount(1);
});

test('results collect in the drawer and can be opened, renamed, deleted and kept', async ({ page }) => {
  await page.goto('/en/pdf/split/');
  await page.locator('[data-file-input]').setInputFiles(await pdfFile('report.pdf', 4));
  await expect(page.locator('[data-grid] canvas')).toHaveCount(4);
  await page.getByRole('button', { name: 'Start a new file at page 3' }).click();
  await page.locator('[data-save]').click();

  await expect(page.locator('[data-toast-text]')).toHaveText('2 files saved to Results');
  await expect(page.locator('[data-files-badge]')).toHaveText('2');
  await page.locator('[data-toast]').getByRole('button', { name: 'Show' }).click();
  await expect(page.locator('[data-files-badge]')).toBeHidden();
  await expect(drawer(page).getByRole('tab', { name: /Results/ })).toHaveAttribute('aria-selected', 'true');
  const results = drawer(page).locator('[data-files-panel="results"]');
  await expect(results.locator('.run-title')).toContainText('PDF Split · report.pdf');
  await expect(results.locator('[data-name]')).toHaveText(['report_part1_pages_1-2.pdf', 'report_part2_pages_3-4.pdf']);

  // Open a result in another tool.
  await results.getByRole('button', { name: 'More actions for report_part1_pages_1-2.pdf' }).click();
  await page.getByRole('menuitem', { name: 'PDF Merge' }).click();
  await expect(page).toHaveURL(/\/en\/pdf\/merge\/$/);
  await expect(page.locator('[data-files] .name')).toHaveText(['report_part1_pages_1-2.pdf']);

  // Rename keeps the extension.
  await openFiles(page);
  await drawer(page).getByRole('tab', { name: /Results/ }).click();
  await results.getByRole('button', { name: 'More actions for report_part2_pages_3-4.pdf' }).click();
  await page.getByRole('menuitem', { name: 'Rename' }).click();
  const input = results.getByRole('textbox', { name: 'New name for report_part2_pages_3-4.pdf' });
  await input.fill('ending');
  await input.press('Enter');
  await expect(results.locator('[data-name]')).toHaveText(['report_part1_pages_1-2.pdf', 'ending.pdf']);

  // Still there after a reload.
  await page.reload();
  await drawer(page).getByRole('tab', { name: /Results/ }).click();
  await expect(results.locator('[data-name]')).toHaveText(['report_part1_pages_1-2.pdf', 'ending.pdf']);

  await results.getByRole('button', { name: 'More actions for ending.pdf' }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await expect(results.locator('[data-name]')).toHaveText(['report_part1_pages_1-2.pdf']);

  // Move to My files.
  await results.getByRole('button', { name: 'More actions for report_part1_pages_1-2.pdf' }).click();
  await page.getByRole('menuitem', { name: 'Move to My files' }).click();
  await expect(results.locator('[data-name]')).toHaveCount(0);
  await drawer(page).getByRole('tab', { name: /My files/ }).click();
  await expect(drawer(page).locator('[data-files-panel="mine"] [data-name]')).toContainText(['report_part1_pages_1-2.pdf']);
});

test('add files in the drawer, skip duplicates, then clear everything', async ({ page }, testInfo) => {
  await page.goto('/en/');
  await openFiles(page);
  const add = drawer(page).locator('[data-files-add]');
  // A real file on disk, so picking it twice gives the same date.
  const a = testInfo.outputPath('a.pdf');
  await writeFile(a, (await pdfFile('a.pdf', 1)).buffer);
  const notes = testInfo.outputPath('notes.txt');
  await writeFile(notes, 'hi');
  await add.setInputFiles([a, notes]);
  const names = drawer(page).locator('[data-files-panel="mine"] [data-name]');
  await expect(names).toHaveCount(2);
  // No tool on the home page, so no "Usable in" list.
  await expect(drawer(page).locator('[data-usable-section]')).toBeHidden();

  await add.setInputFiles([a]);
  await expect(names).toHaveCount(2);

  await drawer(page).getByRole('button', { name: 'Clear all' }).click();
  await drawer(page).getByRole('button', { name: 'Delete all' }).click();
  await expect(names).toHaveCount(0);
  await expect(drawer(page).getByText('No files yet.')).toBeVisible();
});

test('Merge takes several picked files at once; others are listed apart', async ({ page }) => {
  await page.goto('/en/pdf/merge/');
  await openFiles(page);
  await drawer(page)
    .locator('[data-files-add]')
    .setInputFiles([
      await pdfFile('one.pdf', 1),
      await pdfFile('two.pdf', 2),
      { name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from('x') },
    ]);
  await expect(drawer(page).locator('[data-usable-list] [data-name]')).toHaveCount(2);
  await expect(drawer(page).locator('[data-other-list] [data-name]')).toHaveText(['photo.png']);
  await drawer(page).getByRole('checkbox', { name: 'Select one.pdf' }).check();
  await drawer(page).getByRole('checkbox', { name: 'Select two.pdf' }).check();
  await drawer(page).getByRole('button', { name: 'Add 2 to PDF Merge' }).click();
  await expect(page.locator('[data-files] .name')).toHaveText(['one.pdf', 'two.pdf']);
});
