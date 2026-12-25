import { test, expect } from './fixtures';
import { STORAGE_KEY as ENDLESS_KEY, emptyEndless } from '../src/core/endless';

// Stage 131: someone whose first page is endless practice.

test('a newcomer sees what the round\'s other keys do, every round of the first set', async ({ page }) => {
  await page.goto('/endless');
  const main = page.getByTestId('endless');
  const legend = page.getByTestId('endless-legend');
  for (let i = 0; i < 3; i++) {
    const uses = (await main.getAttribute('data-uses'))!.split(' ');
    const focus = (await page.getByTestId('endless-focus').locator('kbd').innerText()).trim();
    const others = uses.filter((c) => c !== focus);
    await expect(legend).toBeVisible();
    if (others.length) for (const c of others) await expect(legend.locator('kbd', { hasText: c })).toHaveCount(1);
    else await expect(legend.locator('kbd')).toHaveCount(0);
    const id = await main.getAttribute('data-round');
    await page.keyboard.press('F2');
    await expect(main).not.toHaveAttribute('data-round', id!);
  }
});

test('after the first set the legend is gone', async ({ page }) => {
  await page.addInitScript(
    ([key, value]) => localStorage.setItem(key!, value!),
    [ENDLESS_KEY, JSON.stringify({ ...emptyEndless(), totalRounds: 25 })],
  );
  await page.goto('/endless');
  await expect(page.getByTestId('endless-focus')).toBeVisible();
  await expect(page.getByTestId('endless-legend')).toHaveCount(0);
});

test('a friend\'s daily link says what to beat before the first round', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-23T12:00:00Z'));
  await page.goto('/endless/daily?date=2026-12-23&vs=42&s=2');
  await expect(page.getByTestId('endless-daily-vs')).toContainText('42 keys/min');
  await page.goto('/endless/daily?date=2026-12-23');
  await expect(page.getByTestId('endless-daily-intro')).toBeVisible();
  await expect(page.getByTestId('endless-daily-vs')).toHaveCount(0);
});
