import { DEMOS } from '../src/levels/demos';
import { LEVELS } from '../src/levels';
import { STORAGE_KEY } from '../src/core/storage';
import { expect, test } from './fixtures';

/** A save where every level before this one is finished. */
const upTo = (id: string, also = false) => {
  const n = LEVELS.findIndex((l) => l.id === id) + (also ? 1 : 0);
  const best = Object.fromEntries(LEVELS.slice(0, n).map((l) => [l.id, { levelVersion: l.version, stars: 3, keys: l.recommended.keys.length }]));
  return JSON.stringify({ version: 4, records: [], best, personalBest: {}, review: {}, growth: { dailies: [], reviews: [], uses: {}, achieved: [], quests: [], kata: {} } });
};
const open = async (page: import('@playwright/test').Page, id: string, finished = false) => {
  await page.addInitScript(([k, s]) => localStorage.setItem(k, s), [STORAGE_KEY, upTo(id, finished)] as const);
  await page.goto(`/levels/${id}`);
  await expect(page.locator('.cm-content')).toBeFocused();
};

test('every demonstration does something in the real editor and ends in Normal mode', async ({ page }) => {
  await page.goto('/harness.html');
  await expect(page).toHaveTitle('harness ready');
  for (const [id, d] of Object.entries(DEMOS)) {
    const setup = { text: d.text, start: d.start, editable: true, clipboard: d.clipboard };
    const frames = await page.evaluate(([s, k]) => (window as any).record(s, k), [setup, d.groups.flat()] as const);
    const look = (f: any) => JSON.stringify([f.text, f.cursor, f.mode, f.prompt]);
    expect.soft(frames.at(-1).mode, id).toBe('normal');
    expect.soft(new Set(frames.map(look)).size, id).toBeGreaterThan(1);
    expect.soft(Math.max(...frames.map((f: any) => f.text.length)), id).toBeLessThanOrEqual(4);
  }
});

test('a new command is acted out once, and the editor stays where it is', async ({ page }) => {
  await open(page, 'cgn-dot');
  const demo = page.getByTestId('demo');
  await expect(demo).toHaveAttribute('data-state', 'running');
  const top = () => page.locator('.cm-editor').evaluate((e) => [e.getBoundingClientRect().top, document.documentElement.scrollHeight]);
  const before = await top();
  // The search result is marked before it goes.
  await expect(demo.locator('.demo-gone')).toHaveText(['c', 'a', 't']);
  expect(await top()).toEqual(before);
  await expect(demo).toHaveAttribute('data-state', 'end', { timeout: 15_000 });
  await expect(demo.locator('.demo-text')).toHaveText('cat dog fox fox');
  expect(await top()).toEqual(before);
  // Starting over does not run it again; the button does, and leaves the keys to the editor.
  await page.keyboard.press('F2');
  await expect(demo).toHaveAttribute('data-state', 'start');
  await page.getByTestId('demo-button').click();
  await expect(demo).toHaveAttribute('data-state', 'running');
  await expect(page.locator('.cm-content')).toBeFocused();
  await page.getByTestId('demo-button').click();
  await expect(demo).toHaveAttribute('data-state', 'end');
});

test('playing ends the demonstration, and it leaves no trace in the level', async ({ page }) => {
  await open(page, 'cgn-dot');
  await expect(page.getByTestId('demo')).toHaveAttribute('data-state', 'running');
  await page.keyboard.press('j');
  await expect(page.getByTestId('demo')).toHaveAttribute('data-state', 'end');
  await expect(page.getByTestId('key-count')).toHaveText('1');
  // No search and no change of the demonstration's is left for n or the dot.
  await page.keyboard.press('.');
  await expect(page.locator('.cm-content')).toContainText('let item = get();');
});

test('nothing runs by itself for reduced motion or on a finished level', async ({ page }) => {
  await open(page, 'cgn-dot', true);
  await expect(page.getByTestId('demo')).toHaveAttribute('data-state', 'start');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/levels/survive-insert');
  await expect(page.getByTestId('demo')).toHaveAttribute('data-state', 'start');
});

test('the letters of the text stand under their place in the target', async ({ page }) => {
  await open(page, 'op-delete');
  const left = (sel: string) =>
    page.locator(sel).first().evaluate((el) => {
      const text = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      let n = text.nextNode()!;
      while (!n.textContent!.includes('his sentence') && !n.textContent!.includes('This sentence')) n = text.nextNode()!;
      const r = document.createRange();
      const at = n.textContent!.indexOf('his sentence');
      r.setStart(n, at);
      r.setEnd(n, at + 1);
      return r.getBoundingClientRect().left;
    });
  expect(Math.abs((await left('.target-text')) - (await left('.cm-content')))).toBeLessThan(1);
  // What has to go is marked in the text itself.
  await expect(page.locator('.cm-to-change').first()).toHaveText('very extra ');
});

test('a line that has to go does not make the lines under it look wrong', async ({ page }) => {
  await open(page, 'delete-dd');
  await expect(page.locator('.target-line-diff')).toHaveCount(0);
  await expect(page.locator('.cm-line-diff')).toHaveText(['- DELETE ME', '- DELETE ME too']);
});
