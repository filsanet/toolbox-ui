import { expect, test } from '@playwright/test';
import { downloadFromToast, downloadedBytes, pageWidths, pdfFile, readStoredZip } from './helpers';

test.describe('PDF Split', () => {
  test('click pages to split, then download the parts from the toast', async ({ page }) => {
    await page.goto('/en/pdf/split/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('PDF Split');
    await page.locator('[data-file-input]').setInputFiles(await pdfFile('report.pdf', 6));
    await expect(page.locator('[data-grid] canvas')).toHaveCount(6);

    const save = page.locator('[data-save]');
    await expect(save).toHaveText('Split into 1 file');
    await expect(page.getByText('1 file', { exact: true })).toBeVisible();
    await expect(save).toBeDisabled();

    await page.getByRole('button', { name: 'Start a new file at page 3' }).click();
    await page.getByRole('button', { name: 'Start a new file at page 6' }).click();
    await expect(page.getByText('3 files', { exact: true })).toBeVisible();
    await expect(page.locator('[data-grid] .num').nth(2)).toHaveText('File 2 · 3');
    await expect(save).toHaveText('Split into 3 files');

    const download = await downloadFromToast(page, () => save.click());
    await expect(page.locator('[data-toast-text]')).toHaveText('3 files saved to Results');
    expect(download.suggestedFilename()).toBe('report_split.zip');
    const entries = readStoredZip(await downloadedBytes(download));
    expect(entries.map((e) => e.name)).toEqual([
      'report_part1_pages_1-2.pdf',
      'report_part2_pages_3-5.pdf',
      'report_part3_pages_6.pdf',
    ]);
    expect(await Promise.all(entries.map((e) => pageWidths(e.data)))).toEqual([[301, 302], [303, 304, 305], [306]]);
  });

  test('split every N pages and reset', async ({ page }) => {
    await page.goto('/en/pdf/split/');
    await page.locator('[data-file-input]').setInputFiles(await pdfFile('a.pdf', 5));
    await page.getByRole('spinbutton').fill('2');
    await page.getByRole('button', { name: 'Apply' }).click();
    await expect(page.getByText('3 files', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Reset' }).click();
    await expect(page.getByText('1 file', { exact: true })).toBeVisible();
  });
});

test.describe('PDF Merge', () => {
  test('add files, reorder, remove and merge', async ({ page }) => {
    await page.goto('/en/pdf/merge/');
    await page
      .locator('[data-file-input]')
      .setInputFiles([await pdfFile('first.pdf', 2, 100), await pdfFile('second.pdf', 1, 300)]);
    await expect(page.locator('[data-files] li')).toHaveCount(2);
    await expect(page.getByText('2 files · 3 pages')).toBeVisible();

    await page.locator('[data-add]').setInputFiles([await pdfFile('third.pdf', 2, 500)]);
    await expect(page.getByText('3 files · 5 pages')).toBeVisible();

    await page.getByRole('button', { name: 'Move third.pdf up' }).click();
    await page.getByRole('button', { name: 'Move third.pdf up' }).click();
    await expect(page.locator('[data-files] .name')).toHaveText(['third.pdf', 'first.pdf', 'second.pdf']);
    await expect(page.getByRole('button', { name: 'Move third.pdf up' })).toBeDisabled();

    await page.getByRole('button', { name: 'Remove second.pdf' }).click();
    await expect(page.locator('[data-files] .name')).toHaveText(['third.pdf', 'first.pdf']);

    const download = await downloadFromToast(page, () => page.getByRole('button', { name: 'Merge PDFs' }).click());
    expect(download.suggestedFilename()).toBe('third_merged.pdf');
    expect(await pageWidths(await downloadedBytes(download))).toEqual([501, 502, 101, 102]);
  });

  test('needs two files and skips broken ones', async ({ page }) => {
    await page.goto('/en/pdf/merge/');
    await page.locator('[data-file-input]').setInputFiles([
      await pdfFile('ok.pdf', 1),
      { name: 'broken.pdf', mimeType: 'application/pdf', buffer: Buffer.from('nope') },
    ]);
    await expect(page.getByRole('alert')).toHaveText('broken.pdf could not be opened as a PDF and was skipped.');
    await expect(page.getByText('Add at least two PDFs to merge.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Merge PDFs' })).toBeDisabled();
  });
});

test.describe('PDF Compress', () => {
  test('image compression keeps page count and size', async ({ page }) => {
    await page.goto('/en/pdf/compress/');
    await page.locator('[data-file-input]').setInputFiles(await pdfFile('scan.pdf', 3));
    await expect(page.getByLabel('Balanced')).toBeChecked();
    await expect(page.getByText('Text in the result will not be selectable')).toBeVisible();
    await page.getByRole('button', { name: 'Compress', exact: true }).click();
    await expect(page.locator('[data-result]')).toBeVisible();

    const [download] = await Promise.all([page.waitForEvent('download'), page.locator('.pdf-tool [data-download]').click()]);
    expect(download.suggestedFilename()).toBe('scan_compressed.pdf');
    await expect(page.locator('[data-toast-text]')).toHaveText('1 file saved to Results');
    expect(await pageWidths(await downloadedBytes(download))).toEqual([301, 302, 303]);
  });

  test('keep-text level hides the image warning and produces a valid PDF', async ({ page }) => {
    await page.goto('/ja/pdf/compress/');
    await page.locator('[data-file-input]').setInputFiles(await pdfFile('doc.pdf', 2));
    await page.getByLabel('テキストを保持').check();
    await expect(page.getByText('圧縮後のテキストは選択・検索できなくなります。')).toBeHidden();
    await page.getByRole('button', { name: '圧縮', exact: true }).click();
    await expect(page.locator('[data-result]')).toBeVisible();
    const download = await downloadFromToast(page, async () => {}, 'ダウンロード');
    expect(await pageWidths(await downloadedBytes(download))).toEqual([301, 302]);
  });
});
