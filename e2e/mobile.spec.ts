import { devices } from '@playwright/test';
import { test, expect } from './fixtures';

test.use({ ...devices['Pixel 7'] });

test('phones see a physical keyboard notice', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('This game needs a physical keyboard')).toBeVisible();
  // No horizontal scroll at phone width.
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});
