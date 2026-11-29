import { expect, test } from '@playwright/test';

test('new admin listings retain the default listing category', async ({ page }) => {
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin === 'http://127.0.0.1:4173') return route.continue();
    await route.abort('blockedbyclient');
  });

  await page.goto('/admin.html');
  await page.evaluate(() => document.querySelector('#dashboard').classList.remove('hidden'));
  await page.locator('#newPropertyBtn').click();

  await expect(page.locator('#propertyForm')).toBeVisible();
  await expect(page.locator('[name="listing_type"]')).toHaveValue('New Project');
});
