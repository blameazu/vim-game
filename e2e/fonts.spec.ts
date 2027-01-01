import type { Page } from '@playwright/test';
import { test, expect, devtools, pressKeys, saveWith } from './fixtures';
import { FACES } from '../src/fonts/faces';
import { LEVELS } from '../src/levels';
import { STORAGE_KEY } from '../src/core/storage';

// The site's own typefaces (stage 138), on the built game: only a build cuts them.
test.skip(!FACES.length, 'the site has no typeface of its own');
test.use({ locale: 'zh-TW' });

const OWN = new Set(FACES.map((f) => f.family));
/** What a first visit to home may download, all typefaces together. */
const HOME_FONT_BUDGET = 60_000 * FACES.length;

const files = (page: Page) => page.evaluate(() => performance.getEntriesByType('resource').filter((e) => e.name.endsWith('.woff2')).map((e) => ({ name: e.name.split('/').pop()!, size: (e as PerformanceResourceTiming).encodedBodySize })));

const start = async (page: Page, done: number) =>
  page.addInitScript(([key, value]) => localStorage.setItem(key!, value!), [STORAGE_KEY, saveWith(done)]);

/** The Chinese words that ask for the site's typeface and are drawn, in part, by one of the computer. Leaves the page changed. */
async function inOtherTypefaces(page: Page): Promise<string[]> {
  await page.evaluate(() => document.fonts.ready);
  const cdp = await devtools(page);
  await cdp.send('DOM.enable');
  await cdp.send('CSS.enable');
  // Each piece of text by itself, in an element that the debugging session can ask about.
  const count = await page.evaluate((own) => {
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const found: Text[] = [];
    while (walk.nextNode()) {
      const text = walk.currentNode as Text;
      const box = text.parentElement!;
      if (!/[\u3001-\u301f\u4e00-\u9fa5\uff01-\uff5e]/.test(text.data) || !box.checkVisibility() || box.closest('noscript, .cm-editor, .waiting')) continue;
      const [asked] = getComputedStyle(box).fontFamily.split(',');
      if (own.includes(asked!.replace(/["']/g, ''))) found.push(text);
    }
    for (const text of found) {
      const alone = document.createElement('span');
      alone.dataset.letters = String([...text.data].filter((c) => c > '~' && c < '\u2e80').length);
      text.replaceWith(alone);
      alone.append(text);
    }
    return found.length;
  }, [...OWN]);
  expect(count, 'Chinese on the page').toBeGreaterThan(3);
  const { root } = await cdp.send('DOM.getDocument', { depth: 0 });
  const { nodeIds } = await cdp.send('DOM.querySelectorAll', { nodeId: root.nodeId, selector: '[data-letters]' });
  const wrong: string[] = [];
  for (const nodeId of nodeIds) {
    const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId });
    const system = fonts.filter((f) => !f.isCustomFont).reduce((n, f) => n + f.glyphCount, 0);
    const { attributes } = await cdp.send('DOM.getAttributes', { nodeId });
    // Signs such as arrows and stars may come from the computer.
    if (system > Number(attributes[attributes.indexOf('data-letters') + 1])) {
      const { outerHTML } = await cdp.send('DOM.getOuterHTML', { nodeId });
      wrong.push(`${outerHTML.slice(0, 160)} ${JSON.stringify(fonts.map((f) => [f.familyName, f.glyphCount]))}`);
    }
  }
  await cdp.detach();
  return wrong;
}

test('a first visit downloads only what home shows, and English none of the Chinese', async ({ page, browser, baseURL }) => {
  await page.goto('/');
  await expect(page.getByTestId('continue')).toBeVisible();
  const own = await files(page);
  console.log(`home: ${own.map((f) => `${f.name} ${f.size}`).join(', ')}`);
  expect(own.filter((f) => !/-start-/.test(f.name)).reduce((n, f) => n + f.size, 0), 'over it: run scripts/fonts.ts').toBeLessThan(HOME_FONT_BUDGET);

  const english = await browser.newContext({ locale: 'en-US', baseURL });
  const other = await english.newPage();
  await other.goto('/');
  await expect(other.getByTestId('continue')).toBeVisible();
  await other.waitForTimeout(1000);
  expect((await files(other)).map((f) => f.name).filter((n) => !/-latin-/.test(n))).toEqual([]);
  await english.close();
});

test('every Chinese word of the pages is in the typeface', async ({ page }) => {
  await start(page, 60);
  for (const path of ['/', '/profile', '/profile/settings', '/chapters', '/endless', '/real-vim', '/windows', '/before-dark', `/levels/${LEVELS[20]!.id}`, `/levels/${LEVELS[45]!.id}`]) {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    expect(await inOtherTypefaces(page), path).toEqual([]);
  }
});

test.describe('on a slow line', () => {
  test.use({ serviceWorkers: 'block' });
  for (const path of ['/', `/levels/${LEVELS[0]!.id}`, '/endless']) {
    test(`words show before the typeface is there, and hardly move when it comes: ${path}`, async ({ page }) => {
      let hold = true;
      const waiting: (() => void)[] = [];
      await page.route(/\.woff2/, async (route) => {
        if (hold) await new Promise<void>((done) => waiting.push(done));
        await route.continue();
      });
      await page.addInitScript(() => {
        const w = window as unknown as { moved: number };
        w.moved = 0;
        new PerformanceObserver((list) => list.getEntries().forEach((e) => (w.moved += (e as unknown as { value: number }).value))).observe({ type: 'layout-shift', buffered: true });
      });
      const moved = () => page.evaluate(() => (window as unknown as { moved: number }).moved);
      await page.goto(path, { waitUntil: 'commit' });
      await expect(page.locator(path === '/' ? '[data-testid=continue]' : '.cm-editor.cm-focused')).toBeVisible();
      await page.waitForTimeout(600);
      expect(waiting.length, 'asked for the typeface').toBeGreaterThan(0);
      // With `swap` the browser draws the words in the next typeface of the list meanwhile.
      const displays = await page.evaluate(() => [...document.fonts].filter((f) => f.status === 'loading').map((f) => f.display));
      expect([...new Set(displays)]).toEqual(['swap']);
      const before = await moved();
      hold = false;
      waiting.splice(0).forEach((go) => go());
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(400);
      expect((await moved()) - before).toBeLessThan(0.02);
    });
  }
});

test('what a player types stays in the typefaces of the computer and downloads nothing', async ({ page }) => {
  await start(page, 60);
  await page.goto('/chapters');
  const search = page.getByRole('searchbox');
  await page.waitForLoadState('networkidle');
  const before = (await files(page)).length;
  await search.fill('刪除龘鬱貓咪');
  await page.waitForTimeout(500);
  expect(OWN.has(await search.evaluate((el) => getComputedStyle(el).fontFamily.split(',')[0]!.replace(/["']/g, '')))).toBe(false);
  expect((await files(page)).length).toBe(before);
});

test('offline, a page never opened before has the typeface too', async ({ page, context }) => {
  await start(page, 60);
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.goto('/real-vim');
  await page.waitForLoadState('networkidle');
  expect(await inOtherTypefaces(page)).toEqual([]);
  await context.setOffline(false);
});

test('the first level needs hardly more than the files loaded ahead', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('continue').click();
  await expect(page.locator('.cm-editor.cm-focused')).toBeVisible();
  await pressKeys(page, LEVELS[0]!.recommended.keys);
  await expect(page.getByTestId('result')).toBeVisible();
  await page.waitForTimeout(1500);
  // A few new words since the list was made cost one more small file. More than that: run scripts/fonts.ts.
  expect((await files(page)).filter((f) => !/-(latin|home|start)-/.test(f.name)).length).toBeLessThanOrEqual(FACES.length);
});
