import { test, expect, pressKeys, unlockLevels } from './fixtures';
import { LADDER, STORAGE_KEY as ENDLESS_KEY, emptyEndless } from '../src/core/endless';
import { EDIT_LADDER } from '../src/core/endlessEdit';
import { parseKeys } from '../src/core/keys';

// A word that is only in the pasted text: it must never be stored, sent or put in the address.
const SECRET = 'zorblaxQuantum';
const CODE = `import json
from pathlib import Path

class ${SECRET}:
\tdef __init__(self, path):
\t\tself.path = Path(path)
\t\tself.items = {}

\t# read the file if it is there
\tdef load(self):
\t\tif not self.path.exists():
\t\t\treturn
\t\twith self.path.open() as f:
\t\t\tself.items = json.load(f)

\tdef add(self, name, count=1):
\t\tself.items[name] = self.items.get(name, 0) + count
`;

async function playRound(page: import('@playwright/test').Page) {
  const main = page.getByTestId('endless');
  if (await page.getByTestId('endless-set-end').isVisible()) await page.keyboard.press('Enter');
  const id = await main.getAttribute('data-round');
  const best = parseKeys((await main.getAttribute('data-best'))!.replace(/ /g, ''));
  await expect(page.locator('.cm-content')).toBeFocused();
  await pressKeys(page, best);
  await expect(main).not.toHaveAttribute('data-round', id!);
}

test("practice on the player's own text: rounds come from it, and it never leaves the page", async ({ page }) => {
  await unlockLevels(page, 1);
  await page.addInitScript(
    ([key, value]) => {
      if (!sessionStorage.getItem('seeded-endless')) {
        localStorage.setItem(key!, value!);
        sessionStorage.setItem('seeded-endless', '1');
      }
    },
    [ENDLESS_KEY, JSON.stringify({ ...emptyEndless(), open: LADDER.length, editOpen: EDIT_LADDER.length, totalRounds: 10 })],
  );
  // Whatever the page sends anywhere, the text is not in it.
  const sent: string[] = [];
  page.on('request', (r) => sent.push(`${r.url()} ${r.postData() ?? ''}`));

  await page.goto('/endless');
  await page.getByTestId('endless-own-link').click();
  await expect(page).toHaveURL(/\/endless\/own$/);
  await expect(page.getByTestId('endless-own-private')).toContainText('not saved, synced, sent');
  const input = page.getByLabel('Your text', { exact: true });
  await expect(input).toBeFocused();

  // What cannot be used says why.
  await page.getByTestId('endless-own-start').click();
  await expect(page.getByTestId('endless-own-problem')).toContainText('Paste some text first');
  await input.fill('今天天氣很好。\n我們去公園。\n湖邊有鴨子。\n回家買奶茶。');
  await page.getByTestId('endless-own-start').click();
  await expect(page.getByTestId('endless-own-problem')).toContainText('Only English letters');
  await input.fill('one line\nand another');
  await page.getByTestId('endless-own-start').click();
  await expect(page.getByTestId('endless-own-problem')).toContainText('Too short');

  await input.fill(CODE);
  await page.getByTestId('endless-own-start').click();
  await expect(page.getByTestId('endless-own-intro')).toContainText('Tabs became 4 spaces');
  // Only endless here: no sprint, no daily set.
  await expect(page.getByTestId('endless-mode-daily')).toHaveCount(0);
  await expect(page.getByTestId('endless-mode-sprint')).toHaveCount(0);
  // Pieces start at the left edge: compared without the indent.
  const lines = CODE.replace(/\t/g, '    ').split('\n').map((l) => l.trim());
  for (let i = 0; i < 6; i++) {
    const shown = await page.locator('.cm-line').allTextContents();
    for (const l of shown) if (l.trim()) expect(lines).toContain(l.trim());
    await playRound(page);
  }
  // Edit rounds are made from it too.
  await page.getByTestId('endless-track-edit').click();
  await expect(page.getByTestId('endless-target')).toBeVisible();
  for (let i = 0; i < 4; i++) await playRound(page);

  // Not in the report, the address, storage or anything sent.
  await page.getByTestId('report').locator('summary').click();
  await expect(page.getByTestId('report-preview')).toContainText("the player's own text");
  await expect(page.getByTestId('report-preview')).not.toContainText(SECRET);
  expect(page.url()).not.toContain(SECRET);
  const stored = await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }));
  expect(stored).not.toContain(SECRET);
  expect(stored).not.toContain('self.items');
  expect(sent.join('\n')).not.toContain(SECRET);
  // The rounds were practice all the same.
  const saved = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!), ENDLESS_KEY);
  expect(saved.totalRounds).toBe(20);

  // Back to the game's texts.
  await page.getByTestId('endless-own-stop').click();
  await expect(page).toHaveURL(/\/endless$/);
  await expect(page.getByTestId('endless-own-intro')).toHaveCount(0);
  await expect(page.getByTestId('endless-mode-sprint')).toBeVisible();
  // The last round was on the player's text: the report, still open, has nothing of it either.
  await expect(page.getByTestId('report-preview')).toBeVisible();
  const report = (await page.getByTestId('report-preview').textContent())!;
  for (const l of lines) if (l.length > 6) expect(report).not.toContain(l);
});

test("the browser's Back goes from the own text to the game's texts", async ({ page }) => {
  await unlockLevels(page, 1);
  await page.goto('/endless');
  await expect(page.getByTestId('endless')).toBeVisible();
  await page.evaluate(() => {
    history.pushState({}, '', '/endless/own');
    dispatchEvent(new PopStateEvent('popstate'));
  });
  await page.getByLabel('Your text', { exact: true }).fill(CODE);
  await page.getByTestId('endless-own-start').click();
  await expect(page.getByTestId('endless-own-intro')).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/endless$/);
  await expect(page.getByTestId('endless-own-intro')).toHaveCount(0);
  await playRound(page);
});

test('the link to the own text waits for the first rounds, and a reload starts from the empty box', async ({ page }) => {
  await unlockLevels(page, 1);
  await page.goto('/endless');
  await expect(page.getByTestId('endless')).toBeVisible();
  await expect(page.getByTestId('endless-own-link')).toHaveCount(0);
  await page.goto('/endless/own');
  await page.getByLabel('Your text', { exact: true }).fill(CODE);
  await page.getByTestId('endless-own-start').click();
  await expect(page.getByTestId('endless-own-intro')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Your text', { exact: true })).toHaveValue('');
});
