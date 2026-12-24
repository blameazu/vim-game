import { test, expect } from './fixtures';

// Firefox drops files that are still loading when the player goes elsewhere. The game took that for
// an update and reloaded, which kept the player where they were.
test('opening another address while a page is loading goes there', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('continue')).toBeVisible();
  // The level never finishes loading.
  await page.route(/PlayPage/, () => {});
  await page.getByTestId('continue').click();
  await expect(page).toHaveURL(/\/levels\//);
  await page.goto('/chapters');
  await expect(page.getByTestId('route-0')).toBeVisible();
  await expect(page).toHaveURL(/\/chapters$/);
  expect(await page.evaluate(() => sessionStorage.length)).toBe(0);
});
