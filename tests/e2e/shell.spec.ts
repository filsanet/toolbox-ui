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

test('rail icons slide the tool drawer in and out', async ({ page }) => {
  await page.goto('/en/pdf/save-pages/');
  const drawer = page.locator('#tool-drawer');
  const html = page.locator('html');
  await expect(html).toHaveAttribute('data-drawer', 'open');

  // The drawer opens focused on the current page's family; clicking it again closes.
  const pdf = page.getByRole('button', { name: 'PDF tools' });
  await expect(pdf).toHaveAttribute('aria-expanded', 'true');
  await pdf.click();
  await expect(html).toHaveAttribute('data-drawer', 'closed');
  await expect.poll(async () => (await drawer.boundingBox())?.width ?? 0).toBeLessThan(2);

  const audio = page.getByRole('button', { name: 'Audio tools' });
  await audio.click();
  await expect(html).toHaveAttribute('data-drawer', 'open');
  await expect(audio).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('[data-family-group="audio"]')).toHaveAttribute('data-focused', '');

  // State survives navigation.
  await page.getByRole('button', { name: 'Collapse tool drawer' }).click();
  await page.goto('/en/');
  await expect(html).toHaveAttribute('data-drawer', 'closed');
});

test('drawer lists every tool and search filters it', async ({ page }) => {
  await page.goto('/en/');
  const nav = page.getByRole('navigation', { name: 'All tools' });
  await expect(nav.getByRole('link')).toHaveCount(13);
  await nav.getByPlaceholder('Search tools').fill('convert');
  await expect(nav.getByRole('link', { name: 'Convert' })).toHaveCount(2);
  await expect(nav.getByRole('link', { name: 'Merge' })).toBeHidden();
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
  await expect(page.getByRole('link', { name: '文字認識（OCR）' })).toHaveAttribute('aria-current', 'page');
});
