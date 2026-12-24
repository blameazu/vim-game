import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { test, expect, pressKeys, unlockLevels, openLevel, settle } from './fixtures';
import { LEVELS } from '../src/levels';

/** Every request that leaves the game, except the leaderboard of the level itself. */
function watchRequests(page: Page): string[] {
  const out: string[] = [];
  page.on('request', (r) => {
    if (!/^(http:\/\/localhost|http:\/\/api\.test\/leaderboard|data:|blob:)/.test(r.url())) out.push(r.url());
  });
  return out;
}

test('report a problem from a level: the preview is what GitHub gets, and nothing leaves before that', async ({ page, context }) => {
  const outside = watchRequests(page);
  await context.route('https://github.com/**', (route) => route.fulfill({ contentType: 'text/html', body: 'github' }));
  await unlockLevels(page, LEVELS.length);
  await openLevel(page, 'move-hjkl');
  await pressKeys(page, ['l', 'l', 'j', 'x']); // x is blocked: a message, not a key
  await page.getByTestId('report').locator('summary').click();
  const preview = page.getByTestId('report-preview');
  await expect(preview).toContainText('Keys pressed (3):');
  await expect(preview).toContainText('l l j');
  await expect(preview).toContainText('Last message: ');
  await expect(preview).toContainText('(move-hjkl, v');
  await expect(preview).toContainText(/Browser: (Chrome|Firefox) \d+/);
  await expect(page.getByTestId('report-github')).toBeDisabled();

  // Letters, F2 and F4 while writing do not play, restart or show a hint.
  await page.getByTestId('report-message').click();
  await page.keyboard.type('the j key & <Esc> are odd');
  await page.keyboard.press('F2');
  await page.keyboard.press('F4');
  await expect(page.getByTestId('report-message')).toHaveValue('the j key & <Esc> are odd');
  await expect(page.getByTestId('key-count')).toHaveText('3');
  await expect(page.getByTestId('hints')).toHaveCount(0);

  const text = await preview.textContent();
  expect(outside).toEqual([]);
  const popup = context.waitForEvent('page');
  await page.getByTestId('report-github').click();
  const url = new URL((await popup).url());
  expect(url.origin + url.pathname).toBe('https://github.com/blameazu/vim-game/issues/new');
  expect(`${url.searchParams.get('title')}\n\n${url.searchParams.get('body')}`).toBe(text);
  expect(await (await popup).evaluate(() => [document.referrer, window.opener])).toEqual(['', null]);

  // Without the keys.
  await page.getByTestId('report-keys').uncheck();
  await expect(preview).not.toContainText('l l j');
  // The level goes on where it was.
  await page.locator('.cm-content').click();
  await pressKeys(page, ['j']);
  await expect(page.getByTestId('key-count')).toHaveText('4');
});

test('copy the report instead, and say so when the browser refuses', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { copied: string[]; refuse: boolean };
    w.copied = [];
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (s: string) => (w.refuse ? Promise.reject(new Error('no')) : void w.copied.push(s)) } });
  });
  await openLevel(page, LEVELS[0]!.id);
  await page.getByTestId('report').locator('summary').click();
  const text = await page.getByTestId('report-preview').textContent();
  await page.getByTestId('report-copy').click();
  await expect(page.getByTestId('report-status')).toHaveText('Copied.');
  expect(await page.evaluate(() => (window as unknown as { copied: string[] }).copied)).toEqual([text]);
  await page.evaluate(() => ((window as unknown as { refuse: boolean }).refuse = true));
  await page.getByTestId('report-copy').click();
  await expect(page.getByTestId('report-status')).toContainText('Could not copy');
  expect(await page.evaluate(() => String(window.getSelection()))).toContain('Problem in');
});

for (const [lang, width] of [['en', 1280], ['zh-TW', 800]] as const) {
  test.describe(lang, () => {
    test.use({ locale: lang, viewport: { width, height: 800 } });
    test(`the report on the result screen is readable and accessible (${lang}, ${width}px)`, async ({ page }) => {
      const level = LEVELS[0]!;
      await openLevel(page, level.id);
      await pressKeys(page, level.recommended.keys);
      await expect(page.getByTestId('result')).toBeVisible();
      await page.getByTestId('report').locator('summary').focus();
      // Enter opens it instead of going to the next level.
      await page.keyboard.press('Enter');
      await page.getByTestId('report-message').fill(lang === 'en' ? 'The coach says 3 keys, but I count 4.' : '教練說 3 鍵，可是我數是 4 鍵。');
      await page.getByTestId('report-message').press('r');
      await expect(page.getByTestId('result')).toBeVisible();
      await expect(page.getByTestId('report-preview')).toContainText(level.recommended.keys.join(' '));
      const box = (await page.getByTestId('report').boundingBox())!;
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      await page.getByTestId('report').screenshot({ path: `test-results/report-${lang}.png` });
      const axe = await (await settle(page), new AxeBuilder({ page })).include('[data-testid=report]').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
      expect(axe.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
    });
  });
}
