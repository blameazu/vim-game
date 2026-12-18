import { test, expect, pressKeys, unlockLevels, openLevel } from './fixtures';
import { LEVELS } from '../src/levels';

const idx = (id: string) => LEVELS.findIndex((l) => l.id === id);

// Stage 28: Visual mode, learned in chapter 13, works in later challenges but not in teaching levels.
test('V works in a later challenge and is blocked in a teaching level', async ({ page }) => {
  await unlockLevels(page, idx('indent-case-challenge'));
  await openLevel(page, 'indent-case-challenge');
  // Indent the function body with a line selection: 3 keys, no hint.
  await pressKeys(page, ['j', 'j', 'V', 'j', '>']);
  await expect(page.getByTestId('key-count')).toHaveText('5');
  await expect(page.getByTestId('hint')).not.toContainText('ⓘ');
  await expect(page.locator('.cm-content')).toContainText('  const list = load(api_url);');
  // u in Visual mode lowercases, so it needs gu: open here.
  await pressKeys(page, ['k', 'k', 'v', 'e', 'U']);
  await expect(page.getByTestId('key-count')).toHaveText('10');

  await page.goto('/');
  await openLevel(page, 'case-line');
  await pressKeys(page, ['V']);
  await expect(page.getByTestId('key-count')).toHaveText('0');
  await expect(page.getByTestId('hint')).toContainText('V');
});
