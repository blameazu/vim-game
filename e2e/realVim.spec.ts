import AxeBuilder from '@axe-core/playwright';
import { allowClipboard, test, expect, unlockLevels } from './fixtures';
import { LEVELS } from '../src/levels';

test('home and records lead to the real Vim page; it keeps its address and the chosen editor', async ({ page }) => {
  await page.goto('/');
  // Someone who just arrived sees only the first level.
  await expect(page.getByTestId('continue')).toBeVisible();
  await expect(page.getByTestId('real-vim-link')).toHaveCount(0);
  await unlockLevels(page, 12);
  await page.goto('/');
  await page.getByTestId('real-vim-link').click();
  await expect(page).toHaveURL(/\/real-vim$/);
  await expect(page.getByTestId('guide-open-vim')).toContainText('vim notes.txt');
  await expect(page.getByTestId('guide-open-files')).toContainText(':b todo');
  await expect(page.getByTestId('guide-delete-word-typing')).toContainText('Ctrl-W');
  await page.getByTestId('editor-vscode').check();
  await expect(page.getByTestId('guide-open-files')).toHaveCount(0);
  await expect(page.getByTestId('guide-off-vscode')).toBeVisible();
  await expect(page.getByTestId('guide-open-vim')).toHaveCount(0);
  await page.reload();
  await expect(page.getByTestId('editor-vscode')).toBeChecked();
  await page.goto('/profile/records');
  await page.getByTestId('real-vim-link').click();
  await expect(page.getByTestId('real-vim')).toBeVisible();
  await page.getByTestId('back').click();
  await expect(page.getByTestId('continue')).toBeVisible();
});

test('only learned commands are listed, and a difference waits for its command', async ({ page }) => {
  await unlockLevels(page, 12);
  await page.goto('/real-vim');
  await page.getByTestId('editor-nvim').check();
  const sheet = page.getByTestId('print-sheet');
  await expect(sheet.locator('kbd', { hasText: /^:wq$/ })).toHaveCount(1);
  await expect(sheet.locator('kbd', { hasText: /^Y$/ })).toHaveCount(0);
  await expect(page.getByTestId('guide-capital-y')).toHaveCount(0);
});

test('someone who learned Y hears that Neovim changed it', async ({ page }) => {
  await unlockLevels(page, LEVELS.length);
  await page.goto('/real-vim');
  await page.getByTestId('editor-nvim').check();
  await expect(page.getByTestId('print-sheet').locator('kbd', { hasText: /^Y$/ })).toHaveCount(1);
  await expect(page.getByTestId('guide-capital-y')).toBeVisible();
});

test('the settings can be copied, and only the cheat sheet is printed', async ({ page, context }) => {
  await allowClipboard(context);
  await unlockLevels(page, LEVELS.length);
  await page.goto('/real-vim');
  await page.getByTestId('starter-copy').click();
  await expect(page.getByRole('status')).toHaveText('Copied');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('source $VIMRUNTIME/defaults.vim');
  await page.emulateMedia({ media: 'print' });
  await expect(page.getByTestId('print-sheet')).toBeVisible();
  await expect(page.getByTestId('starter')).toBeHidden();
  await expect(page.getByTestId('print')).toBeHidden();
  await expect(page.locator('.app-header')).toBeHidden();
});

for (const locale of ['en-US', 'zh-TW']) {
  test.describe(locale, () => {
    test.use({ locale });
    test('the page is accessible and fits a narrow window', async ({ page }) => {
      await unlockLevels(page, LEVELS.length);
      await page.goto('/real-vim');
      for (const id of ['vim', 'nvim', 'vscode', 'jetbrains']) {
        await page.getByTestId(`editor-${id}`).check();
        expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join()}`)).toEqual([]);
        if (process.env.SHOTS) await page.screenshot({ path: `/tmp/rv-${locale}-${id}.png`, fullPage: true });
      }
      await page.setViewportSize({ width: 390, height: 800 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
      if (process.env.SHOTS) {
        await page.setViewportSize({ width: 1000, height: 800 });
        await page.emulateMedia({ media: 'print' });
        await page.pdf({ path: `/tmp/rv-${locale}.pdf`, format: 'A4' });
        await page.emulateMedia({ media: 'screen' });
        await page.goto('/');
        await page.screenshot({ path: `/tmp/rv-${locale}-home.png`, fullPage: true });
      }
    });
  });
}
