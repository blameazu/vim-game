import { test, expect, unlockLevels } from './fixtures';
import { STORAGE_KEY as ENDLESS_KEY, emptyEndless } from '../src/core/endless';

// Stage 125: the profile's records say, week by week, how much faster the player got on the same moves.
const week = (monday: string, speeds: Record<string, number>) => ({ [monday]: { m: Object.fromEntries(Object.entries(speeds).map(([c, t]) => [c, [t * 4, 4]])) } });
const log = (monday: string) => ({ [monday]: { m: { r: 25, k: 75, u: 80, ms: 60_000 } } });

test('weeks of endless practice show the speed on the same moves; one week only says when there will be more', async ({ page }) => {
  await unlockLevels(page, 10);
  const one = { ...emptyEndless(), open: 6, totalRounds: 25, weeks: week('2027-01-04', { h: 600, j: 600, k: 600 }), log: log('2027-01-04') };
  await page.addInitScript(([k, v]) => localStorage.setItem(k!, v!), [ENDLESS_KEY, JSON.stringify(one)]);
  await page.goto('/profile/records');
  await expect(page.getByTestId('speed-need')).toBeVisible();
  await expect(page.getByTestId('speed-move')).toHaveCount(0);
});

test('a new, slower move in the second week does not make the player look slower', async ({ page }) => {
  await unlockLevels(page, 10);
  const data = {
    ...emptyEndless(),
    open: 7,
    totalRounds: 50,
    weeks: { ...week('2027-01-04', { h: 600, j: 600, k: 600 }), ...week('2027-01-11', { h: 500, j: 500, k: 500, w: 1500 }) },
    log: { ...log('2027-01-04'), ...log('2027-01-11') },
  };
  await page.addInitScript(([k, v]) => localStorage.setItem(k!, v!), [ENDLESS_KEY, JSON.stringify(data)]);
  await page.goto('/profile/records');
  await expect(page.getByTestId('speed-move-sentence')).toHaveText('On the same moves you are 20% faster than in your first week here (2 weeks shown).');
  await expect(page.getByTestId('speed-edit')).toHaveCount(0);
  await expect(page.getByTestId('stats-speed').locator('tr')).toHaveCount(2);
});
