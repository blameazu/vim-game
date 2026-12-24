import { test, expect, unlockLevels } from './fixtures';
import { LADDER, STORAGE_KEY as ENDLESS_KEY, emptyEndless } from '../src/core/endless';

// Stage 114: coming back shows where the player left off, and each open move shows its time per key.
test('a return names the last day played, and every move its time per key', async ({ page }) => {
  await unlockLevels(page, 16);
  const before = new Date(Date.now() - 3 * 86_400_000).toISOString().slice(0, 10);
  const samples = Array.from({ length: 12 }, () => ({ e: 1, t: 420 }));
  const data = { ...emptyEndless(), open: 6, totalRounds: 60, skills: Object.fromEntries(LADDER.slice(0, 6).map((c) => [c, samples])), log: { [before]: { m: { r: 25, k: 300, u: 300, ms: 120_000 } } } };
  await page.addInitScript(([k, v]) => localStorage.setItem(k!, v!), [ENDLESS_KEY, JSON.stringify(data)]);
  await page.goto('/endless');
  await expect(page.getByTestId('endless-last-time')).toHaveText('last time: 150 keys/min');
  await expect(page.getByTestId('skill-w')).toContainText('✓ mastered 0.42 s');
  await expect(page.getByTestId('skill-w').locator('.visually-hidden')).toHaveText('mastered ');
});
