import { expect, test } from '@playwright/test';

test.describe('language redirect', () => {
  test.use({ locale: 'ja-JP' });
  test('sends Japanese browsers to /ja/', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveURL(/\/ja\/$/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'ja');
  });
});

test('sends other browsers to /en/ and remembers a manual switch', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/en\/$/);
  await page.getByRole('link', { name: '日本語に切り替え' }).click();
  await expect(page).toHaveURL(/\/ja\/$/);
  await page.goto('/');
  await expect(page).toHaveURL(/\/ja\/$/);
});

test('drawer starts hidden and a rail icon shows only that family', async ({ page }) => {
  await page.goto('/en/pdf/save-pages/');
  const html = page.locator('html');
  const drawer = page.locator('#tool-drawer');
  const nav = page.getByRole('navigation', { name: 'Tools' });
  await expect(html).toHaveAttribute('data-drawer', 'closed');
  await expect.poll(async () => (await drawer.boundingBox())?.width ?? 0).toBeLessThan(2);

  const audio = page.getByRole('button', { name: 'Audio tools' });
  await audio.click();
  await expect(html).toHaveAttribute('data-drawer', 'open');
  await expect(audio).toHaveAttribute('aria-expanded', 'true');
  await expect(nav.getByRole('heading', { name: 'Audio' })).toBeVisible();
  await expect(nav.getByRole('link')).toHaveText(['Record', 'Edit', 'Convert']);

  // Another icon swaps the section; the same icon again hides the drawer.
  const pdf = page.getByRole('button', { name: 'PDF tools' });
  await pdf.click();
  await expect(nav.getByRole('link')).toHaveText(['OCR', 'Save pages', 'Split', 'Merge', 'Compress']);
  await pdf.click();
  await expect(html).toHaveAttribute('data-drawer', 'closed');

  // Escape and the chevron also hide it.
  await pdf.click();
  await page.keyboard.press('Escape');
  await expect(html).toHaveAttribute('data-drawer', 'closed');
  await pdf.click();
  await page.getByRole('button', { name: 'Collapse tool drawer' }).click();
  await expect(html).toHaveAttribute('data-drawer', 'closed');
});

test('picking a tool from the drawer hides it', async ({ page }) => {
  await page.goto('/en/');
  await page.getByRole('button', { name: 'Video tools' }).click();
  await page.getByRole('navigation', { name: 'Tools' }).getByRole('link', { name: 'Extract audio' }).click();
  await expect(page).toHaveURL(/\/en\/video\/extract-audio\/$/);
  await expect(page.locator('html')).toHaveAttribute('data-drawer', 'closed');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Video Extract audio');
});

test('theme toggle switches and persists', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/en/');
  const html = page.locator('html');
  await expect(html).toHaveAttribute('data-theme', 'light');
  await page.getByRole('button', { name: 'Switch to dark theme' }).click();
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await page.reload();
  await expect(html).toHaveAttribute('data-theme', 'dark');
});

test('tool pages show the family before the tool name', async ({ page }) => {
  await page.goto('/ja/pdf/ocr/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('PDF 文字認識（OCR）');
  await expect(page.getByTestId('coming-soon')).toBeVisible();
  await page.getByRole('button', { name: 'PDFのツール' }).click();
  await expect(page.getByRole('link', { name: '文字認識（OCR）' })).toHaveAttribute('aria-current', 'page');
});
