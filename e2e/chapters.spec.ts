import AxeBuilder from '@axe-core/playwright';
import { test, expect, pressKeys, readSave, unlockLevels } from './fixtures';
import { LEVELS, TASKS } from '../src/levels';

const firstOf = (chapter: number) => LEVELS.find((l) => l.chapter === chapter)!;
const before = (chapter: number) => LEVELS.findIndex((l) => l.chapter === chapter);

test('a newcomer who knows some Vim starts further on, and can go back to the normal way', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('intro-chapters')).toBeVisible();
  if (process.env.SHOTS) await page.screenshot({ path: '/tmp/ch-new.png', fullPage: true });
  await page.getByTestId('intro-chapters').click();
  await expect(page).toHaveURL(/\/chapters$/);
  await expect(page.getByTestId('route-0')).toHaveAttribute('aria-current', 'step');
  await expect(page.getByTestId('route-started')).toHaveCount(0);
  await page.getByTestId('route-start-9').click();
  await expect(page).toHaveURL(new RegExp(`${firstOf(9).id}$`));

  // Home goes on from there; nothing counts as finished.
  await page.goto('/');
  await expect(page.getByTestId('intro')).toHaveCount(0);
  await page.getByTestId('continue').click();
  await expect(page).toHaveURL(new RegExp(`${firstOf(9).id}$`));
  expect((await readSave(page)).best).toEqual({});

  await page.goto('/chapters');
  await expect(page.getByTestId('route-9')).toHaveAttribute('aria-current', 'step');
  await expect(page.getByTestId('route-play-3')).toBeVisible();
  await page.getByTestId('route-from-top').click();
  await expect(page.getByTestId('route-started')).toHaveCount(0);
  await expect(page.getByTestId('route-0')).toHaveAttribute('aria-current', 'step');
  await expect(page.getByTestId('route-start-3')).toBeVisible();
});

test('a command is found by its keys or by a word, with the level that teaches it', async ({ page }) => {
  await unlockLevels(page, before(5));
  await page.goto('/chapters');
  await page.getByTestId('route-search').fill('ctrl-a');
  await expect(page.getByTestId('route-found').getByRole('listitem')).toHaveCount(1);
  await expect(page.getByTestId('found-start-24')).toBeVisible();
  await page.getByTestId('route-search').fill('paste');
  await expect(page.getByTestId('route-found').locator('kbd').filter({ hasText: /^p$/ }).first()).toBeVisible();
  // By the situation too.
  await page.getByTestId('route-search').fill('caps lock');
  await expect(page.getByTestId('route-found')).toContainText('g~~');
  await page.getByTestId('route-search').fill('zzz');
  await expect(page.getByTestId('route-none')).toBeVisible();
  await page.getByTestId('route-search').fill('w');
  const level = LEVELS.find((l) => l.newCommands.some((c) => c.keys.split(' ').includes('w')))!;
  await page.getByTestId(`found-${level.id}`).click();
  await expect(page).toHaveURL(new RegExp(`${level.id}$`));
});

for (const locale of ['en-US', 'zh-TW']) {
  test.describe(locale, () => {
    test.use({ locale });
    test('at chapter 5 the page is accessible, fits a narrow window, and shows where you are', async ({ page, browserName }) => {
      test.skip(browserName === 'firefox', 'the accessibility checker crashes the test Firefox');
      await unlockLevels(page, before(5));
      await page.goto('/');
      await expect(page.getByTestId('chapters-link')).toBeVisible();
      if (process.env.SHOTS) await page.screenshot({ path: `/tmp/ch-${locale}-home.png`, fullPage: true });
      await page.getByTestId('chapters-link').click();
      await expect(page.getByTestId('route-5')).toHaveAttribute('aria-current', 'step');
      const check = async () => expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join()}`)).toEqual([]);
      await check();
      if (process.env.SHOTS) await page.screenshot({ path: `/tmp/ch-${locale}.png`, fullPage: true });
      await page.getByTestId('route-search').fill('ciw');
      await expect(page.getByTestId('route-found')).toBeVisible();
      await check();
      if (process.env.SHOTS) await page.screenshot({ path: `/tmp/ch-${locale}-find.png`, fullPage: true });
      await page.getByTestId('route-search').fill('');
      await page.setViewportSize({ width: 390, height: 800 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
      if (process.env.SHOTS) {
        await page.screenshot({ path: `/tmp/ch-${locale}-narrow.png` });
        await page.setViewportSize({ width: 1280, height: 800 });
        await page.getByTestId('route-start-14').click();
        await page.goto('/');
        await expect(page.getByTestId('chapters-link')).toBeVisible();
        await page.screenshot({ path: `/tmp/ch-${locale}-skipped.png`, fullPage: true });
      }
    });
  });
}

test('who started at chapter 31 and finished it is done, and is not sent to the first level (stage 146)', async ({ page }) => {
  await page.goto('/chapters');
  await page.getByTestId('route-start-31').click();
  const levels = LEVELS.filter((l) => l.chapter === 31);
  for (const l of levels) {
    await expect(page.getByTestId('game')).toHaveAttribute('data-level', l.id);
    await expect(page.locator('.cm-content')).toBeFocused();
    await pressKeys(page, l.recommended.keys);
    await expect(page.getByTestId('result')).toBeVisible();
    if (l !== levels.at(-1)) await page.getByTestId('next').click();
  }
  await expect(page.getByTestId('way-done')).toContainText('everything from chapter 31 on');
  await page.goto('/');
  await expect(page.getByTestId('path-done')).toContainText('from chapter 31 on');
  // The big button leads to a real task that these levels opened, not to the easiest one.
  await page.getByTestId('continue').click();
  await expect(page).toHaveURL(new RegExp(`${TASKS.find((t) => levels.some((l) => l.id === t.unlockAfter))!.id}`));
  await page.goto('/chapters');
  await expect(page.locator('[aria-current=step]')).toHaveCount(0);
  await expect(page.getByTestId('route-from-top')).toContainText(`1. ${LEVELS[0]!.title.en}`);
});

test('a link to a locked level says why the player is at home (stage 146)', async ({ page }) => {
  const i = before(6) + 1;
  await page.goto(`/levels/${LEVELS[i]!.id}`);
  await expect(page.getByTestId('link-locked')).toContainText(`level ${i + 1}, ${LEVELS[i]!.title.en}`);
  await page.getByTestId('link-chapters').click();
  await expect(page.getByTestId('chapters-page')).toBeVisible();
  await page.goBack();
  await expect(page.getByTestId('link-locked')).toHaveCount(0);
  await page.goto('/levels/nothing-here');
  await expect(page.getByTestId('level-select')).toBeVisible();
  await expect(page.getByTestId('link-locked')).toHaveCount(0);
});
