import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { PDFDocument, StandardFonts } from 'pdf-lib';

async function makePdf(pages: number): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= pages; i++) {
    const page = doc.addPage([300 + i, 400]);
    page.drawText(`Page ${i}`, { x: 40, y: 200, size: 36, font });
  }
  return Buffer.from(await doc.save());
}

test('select pages from thumbnails and save them as a new PDF', async ({ page }) => {
  await page.goto('/en/pdf/save-pages/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('PDF Save pages');

  await page.locator('[data-file-input]').setInputFiles({
    name: 'quarterly.pdf',
    mimeType: 'application/pdf',
    buffer: await makePdf(4),
  });

  const thumbs = page.getByRole('button', { name: /^Page \d$/ });
  await expect(thumbs).toHaveCount(4);
  await expect(page.locator('[data-grid] canvas')).toHaveCount(4);
  await expect(page.getByText('4 pages')).toBeVisible();

  const save = page.getByRole('button', { name: 'Save selected pages' });
  await expect(save).toBeDisabled();
  await page.getByRole('button', { name: 'Page 2' }).click();
  await page.getByRole('button', { name: 'Page 4' }).click();
  await expect(page.getByRole('button', { name: 'Page 2' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('2 of 4 selected')).toBeVisible();

  const [download] = await Promise.all([page.waitForEvent('download'), save.click()]);
  expect(download.suggestedFilename()).toBe('quarterly_pages_2_4.pdf');
  const out = await PDFDocument.load(await readFile((await download.path())!));
  expect(out.getPages().map((p) => p.getWidth())).toEqual([302, 304]);
});

test('select all and clear', async ({ page }) => {
  await page.goto('/en/pdf/save-pages/');
  await page.locator('[data-file-input]').setInputFiles({ name: 'a.pdf', mimeType: 'application/pdf', buffer: await makePdf(3) });
  await page.getByRole('button', { name: 'Select all' }).click();
  await expect(page.getByText('3 of 3 selected')).toBeVisible();
  await page.getByRole('button', { name: 'Clear' }).click();
  await expect(page.getByText('0 of 3 selected')).toBeVisible();
});

test('shows an error for a file that is not a PDF', async ({ page }) => {
  await page.goto('/en/pdf/save-pages/');
  await page.locator('[data-file-input]').setInputFiles({ name: 'note.pdf', mimeType: 'application/pdf', buffer: Buffer.from('not a pdf') });
  await expect(page.getByRole('alert')).toHaveText('That file could not be opened as a PDF.');
});

test('works in Japanese', async ({ page }) => {
  await page.goto('/ja/pdf/save-pages/');
  await page.locator('[data-file-input]').setInputFiles({ name: 'a.pdf', mimeType: 'application/pdf', buffer: await makePdf(2) });
  await page.getByRole('button', { name: '1ページ目' }).click();
  await expect(page.getByText('2ページ中1ページを選択')).toBeVisible();
});
