import AxeBuilder from '@axe-core/playwright';
import { test, expect, pressKeys, readSave, settle } from './fixtures';
import { LEVELS } from '../src/levels';

const first = LEVELS[0]!;

test('the language can be switched to Traditional Chinese and back, and progress stays', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByTestId('continue')).toContainText('Start:');
  await page.getByTestId('nav-profile').click();
  await page.getByTestId('profile-tab-settings').click();
  await expect(page.getByTestId('language-auto')).toHaveAttribute('aria-pressed', 'true');

  await page.getByTestId('language-zh-TW').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hant-TW');
  await expect(page.getByTestId('language-zh-TW')).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('nav-select').click();
  await expect(page.getByTestId('continue')).toContainText('開始：');
  await expect(page.getByTestId('continue')).toContainText('輸入一些文字');
  await page.screenshot({ path: 'test-results/zh-home.png', fullPage: true });

  // Play the first level in Chinese: intro, then the coach on the result screen.
  await page.getByTestId('continue').click();
  await expect(page.locator('.cm-content')).toBeFocused();
  await expect(page.getByTestId('game')).toContainText('按 i 進入 Insert 模式');
  await pressKeys(page, first.recommended.keys);
  await expect(page.getByTestId('result')).toBeVisible();
  await expect(page.getByTestId('result')).toContainText('過關');
  await expect(page.getByTestId('coach-tip')).toContainText('推薦解');
  await page.screenshot({ path: 'test-results/zh-result.png', fullPage: true });
  const axe = await (await settle(page), new AxeBuilder({ page })).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  expect(axe.violations.map((v) => v.id)).toEqual([]);

  await page.goto('/profile/settings');
  await page.getByTestId('language-en').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await page.getByTestId('nav-select').click();
  await expect(page.getByTestId('continue')).toContainText('Continue:');
  expect((await readSave(page)).records).toHaveLength(1);
});

test.describe('a Chinese browser', () => {
  test.use({ locale: 'zh-TW' });

  test('gets Traditional Chinese on Auto', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hant-TW');
    await expect(page.getByTestId('intro')).toContainText('同一段路');
    const axe = await (await settle(page), new AxeBuilder({ page })).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
    expect(axe.violations.map((v) => v.id)).toEqual([]);
  });
});
