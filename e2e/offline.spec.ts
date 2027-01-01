import { GUIDE_PAGES } from '../src/site/guidePage';
import AxeBuilder from '@axe-core/playwright';
import { test, expect, clickLevel, pressKeys, readSave, saveWith } from './fixtures';
import { LEVELS } from '../src/levels';
import { STORAGE_KEY } from '../src/core/storage';
import { STAGE1_LEVELS } from '../src/levels/stage1';

test('installs as an app and keeps working offline, with progress kept', async ({ page, context }) => {
  await page.goto('/');
  // Installable: a manifest with icons.
  const manifest = await page.evaluate(async () => {
    const href = document.querySelector('link[rel="manifest"]')!.getAttribute('href')!;
    return (await fetch(href)).json();
  });
  expect(manifest).toMatchObject({ display: 'standalone', start_url: './' });
  expect(manifest.icons.map((i: { sizes: string }) => i.sizes)).toEqual(expect.arrayContaining(['192x192', '512x512']));

  // The service worker installs and caches every file.
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);

  // Play the first level online.
  const first = LEVELS[0]!;
  await clickLevel(page, `level-${first.id}`);
  await expect(page.locator('.cm-content')).toBeFocused();
  await pressKeys(page, first.recommended.keys);
  await expect(page.getByTestId('result')).toBeVisible();

  // Offline: reload, the game still loads, progress is there, and a level can be played.
  await context.setOffline(true);
  // A reload keeps the result page, from the cache.
  await page.reload();
  await expect(page.getByTestId('result')).toBeVisible();
  await page.getByTestId('nav-select').click();
  await expect(page.getByTestId('level-select')).toBeVisible();
  await expect(page.getByTestId(`level-${first.id}`).locator('[data-stars]')).toHaveAttribute('data-stars', '3');
  const second = LEVELS[1]!;
  await clickLevel(page, `level-${second.id}`);
  await expect(page.locator('.cm-content')).toBeFocused();
  await pressKeys(page, second.recommended.keys);
  await expect(page.getByTestId('result')).toBeVisible();
  await page.screenshot({ path: 'test-results/offline.png', fullPage: true });
  const save = await readSave(page);
  expect(save.records.map((r: { levelId: string }) => r.levelId)).toEqual([first.id, second.id]);
  await context.setOffline(false);
});

test('opening another file of the site does not replace the game offline', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await page.goto('/manifest.webmanifest');
  await context.setOffline(true);
  await page.goto('/');
  await expect(page.getByTestId('level-select')).toBeVisible();
  await context.setOffline(false);
});

test('without a server address there is no leaderboard and no other players', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('nav-profile')).toBeVisible();
  await expect(page.getByTestId('nav-leaderboard')).toHaveCount(0);
  // The leaderboard and map addresses go home; settings has no account form.
  for (const path of ['/leaderboard', '/map']) {
    await page.goto(path);
    await expect(page.getByTestId('level-select')).toBeVisible();
    await expect(page).toHaveURL(/\/$/);
  }
  await page.goto('/profile/settings');
  await expect(page.getByTestId('settings')).toBeVisible();
  await expect(page.getByTestId('account')).toHaveCount(0);
});

// Load size: what the home screen needs on a first visit, measured on the built game.
// Budget: about 15% above today's size (docs/decisions.md), so growth is a choice, not an accident.
const HOME_JS_BUDGET = 540_000;
const HOME_CSS_BUDGET = 31_000;

test('the home screen loads within its size budget and without the editor', async ({ page }) => {
  const scripts: { url: string; size: number; code: string }[] = [];
  const styles: { url: string; size: number }[] = [];
  page.on('response', async (res) => {
    if (res.request().serviceWorker()) return;
    const type = res.request().resourceType();
    if (type !== 'script' && type !== 'stylesheet') return;
    const body = await res.body();
    const size = body.length;
    if (type === 'script') scripts.push({ url: res.url(), size, code: body.toString() });
    // The rules of the site's own typefaces grow with the texts, not with the look: e2e/fonts.spec.ts has their limit.
    else styles.push({ url: res.url(), size: body.toString().replace(/@font-face ?\{[^}]*\}/g, '').length });
  });
  await page.goto('/');
  await expect(page.getByTestId('continue')).toBeVisible();
  await page.waitForLoadState('networkidle');
  // A level's files load ahead, but only after the home screen shows (stage 100): they are not what a player waits for.
  const early = await page.evaluate(() => {
    const shown = performance.getEntriesByName('home-shows')[0]!.startTime;
    return performance.getEntriesByType('resource').filter((e) => e.startTime < shown).map((e) => e.name);
  });
  expect(scripts.some((s) => /PlayPage/.test(s.url)), 'the level screen loads ahead').toBe(true);
  scripts.splice(0, scripts.length, ...scripts.filter((s) => early.includes(s.url)));
  const js = scripts.reduce((n, s) => n + s.size, 0);
  const css = styles.filter((s) => early.includes(s.url)).reduce((n, s) => n + s.size, 0);
  console.log(`home: ${scripts.length} scripts, ${js} bytes of JS, ${css} bytes of CSS`);
  expect(scripts.map((s) => s.url).filter((u) => /editor|engine|solver|(Play|Result|Profile)Page|(Endless|Leaderboard)Screen|\/pages-|zh-TW/.test(u)), 'loaded only when needed').toEqual([]);
  // Home knows the levels by name only (src/levels/outline.ts), but for the first few, which the intro takes one from.
  // One import of src/levels brings all their texts back.
  expect(LEVELS.filter((l) => !STAGE1_LEVELS.includes(l) && scripts.some((s) => s.code.includes(l.hints[1].en))).map((l) => l.id), 'levels loaded whole').toEqual([]);
  expect(js).toBeLessThanOrEqual(HOME_JS_BUDGET);
  expect(css).toBeLessThanOrEqual(HOME_CSS_BUDGET);
});

test('every screen opened from a Chinese home has its text in Chinese', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ locale: 'zh-TW', baseURL, serviceWorkers: 'block' });
  const page = await context.newPage();
  await page.addInitScript(([key, value]) => localStorage.setItem(key!, value!), [STORAGE_KEY, saveWith(LEVELS.length)]);
  // The files of the level screen come late: a screen must wait for its text, not show English meanwhile.
  await page.route(/zh-TW-levels/, async (route) => {
    await new Promise((done) => setTimeout(done, 800));
    await route.continue();
  });
  const level = LEVELS[20]!;
  await page.goto('/');
  await page.getByTestId('continue').waitFor();
  await page.goto(`/levels/${level.id}`);
  await expect(page.locator('.cm-content')).toBeVisible();
  const text = await page.getByTestId('game').innerText();
  for (const line of level.intro) expect(text).not.toContain(line.en.replaceAll('`', ''));
  await context.close();
});

for (const locale of ['en-US', 'zh-TW']) {
  test(`the page names every file the ${locale} home screen needs, so they download together`, async ({ browser, baseURL }) => {
    const context = await browser.newContext({ locale, baseURL, serviceWorkers: 'block' });
    const page = await context.newPage();
    const loaded: string[] = [];
    page.on('request', (req) => {
      if (req.resourceType() === 'script') loaded.push(new URL(req.url()).pathname);
    });
    await page.goto('/');
    await expect(page.getByTestId('continue')).toBeVisible();
    // What loads ahead for the next screen, after this one shows, is not part of it.
    await page.waitForFunction(() => performance.getEntriesByName('home-shows').length > 0);
    const { named, early } = await page.evaluate(() => {
      const shown = performance.getEntriesByName('home-shows')[0]!.startTime;
      const pathname = (address: string) => new URL(address, location.href).pathname;
      return {
        named: [...document.querySelectorAll('script[src], link[rel="modulepreload"]')].map((e) => pathname(e.getAttribute('src') ?? e.getAttribute('href')!)),
        early: performance.getEntriesByType('resource').filter((e) => e.startTime < shown).map((e) => pathname(e.name)),
      };
    });
    const start = (files: string[]) => [...new Set(files)].filter((f) => early.includes(f)).sort();
    expect(start(loaded)).toEqual(start(named));
    expect(named.some((f) => f.includes('zh-TW')), 'Chinese text only for a Chinese browser').toBe(locale === 'zh-TW');
    // Home needs the names of levels and commands only: their texts are three times as long (stage 123).
    expect(early.filter((f) => f.includes('zh-TW-levels')), 'the texts of the levels come later').toEqual([]);
    await context.close();
  });
}

for (const path of [`/levels/${LEVELS[0]!.id}`, '/endless']) {
  test(`${path} names the files of its screen, so they download with the first one`, async ({ browser, baseURL }) => {
    const context = await browser.newContext({ locale: 'en-US', baseURL, serviceWorkers: 'block' });
    const page = await context.newPage();
    // The app never arrives: what loads anyway is what the page itself names.
    await page.route(/\/assets\/App-/, () => {});
    const loaded: string[] = [];
    page.on('request', (req) => loaded.push(new URL(req.url()).pathname));
    await page.goto(path, { waitUntil: 'commit' });
    await expect.poll(() => loaded.filter((f) => /\/editor-/.test(f)).length).toBe(1);
    await page.unroute(/\/assets\/App-/);
    const early = [...loaded];
    await page.reload();
    await expect(page.locator('.cm-content')).toBeFocused();
    // Not waited for: the endless helper, and the result page with its parts, which loads in idle time.
    const files = (list: string[]) =>
      [...new Set(list)].filter((f) => /\.(js|css)$/.test(f) && !/\/(App|endlessWorker|ResultPage|FeedbackForm|ShareBox|solver)-/.test(f)).sort();
    expect(files(loaded)).toEqual(files(early));
    await context.close();
  });
}

test('a link to a later level goes home for a new player, and does not load the editor first', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, serviceWorkers: 'block' });
  const page = await context.newPage();
  await page.route(/\/assets\/App-/, () => {});
  const loaded: string[] = [];
  page.on('request', (req) => loaded.push(req.url()));
  await page.goto(`/levels/${LEVELS[20]!.id}`, { waitUntil: 'commit' });
  await expect.poll(() => loaded.filter((u) => /\/App-/.test(u)).length).toBeGreaterThan(0);
  await page.waitForTimeout(300);
  expect(loaded.filter((u) => /editor|PlayPage/.test(u))).toEqual([]);
  await context.close();
});

test.describe('from the page in Chinese', () => {
  test.use({ locale: 'en-US' });
  test('the game opens in Chinese and stays so, and players never download that page', async ({ page, request }) => {
    const errors: string[] = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await page.goto('/zh');
    await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hant-TW');
    expect(await page.evaluate(() => document.scripts.length)).toBe(0);
    expect(await page.evaluate(() => document.images[0]!.naturalWidth)).toBeGreaterThan(0);
    expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()).violations).toEqual([]);
    await page.getByRole('link', { name: '開始玩' }).first().click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hant-TW');
    await expect(page).toHaveURL(/\/$/);
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hant-TW');
    expect(await (await request.get('/sw.js')).text()).not.toMatch(/zh\.html|zh-result/);
    expect(errors).toEqual([]);
  });

  test('a language the player chose stays', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('vim-path-coach/settings', JSON.stringify({ version: 1, language: 'en' })));
    await page.goto('/?lang=zh-TW');
    await expect(page.getByTestId('continue')).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  });
});

test.describe('from a guide', () => {
  test.use({ locale: 'en-US' });

  test('every guide can be read without the game, on a phone too', async ({ page, request }) => {
    const errors: string[] = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    const files = await (await request.get('/sw.js')).text();
    expect(files).not.toContain('guide');
    for (const { page: p, lang } of GUIDE_PAGES) {
      await page.goto(`/${p.path}`);
      await expect(page).toHaveTitle(p.title);
      await expect(page.locator('html')).toHaveAttribute('lang', lang === 'en' ? 'en' : 'zh-Hant-TW');
      expect(await page.evaluate(() => document.scripts.length)).toBe(0);
      for (const width of [320, 1200]) {
        await page.setViewportSize({ width, height: 800 });
        expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${p.path} at ${width}`).toBeLessThanOrEqual(0);
      }
      expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()).violations, p.path).toEqual([]);
    }
    expect(errors).toEqual([]);
  });

  test('a new player starts at its level, in its language, and a later visit changes nothing', async ({ page }) => {
    await page.goto('/guide/zh/text-objects');
    await page.getByRole('link', { name: '去練習' }).click();
    await expect(page.locator('.cm-content')).toBeVisible();
    await expect(page).toHaveURL(/\/levels\/obj-word$/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hant-TW');
    await page.reload();
    await expect(page.locator('.cm-content')).toBeVisible();
    // Now a guide about a later chapter: the way chosen first stays.
    await page.goto('/guide/search-replace');
    await page.getByRole('link', { name: 'Practice now' }).click();
    await expect(page.getByTestId('link-locked')).toBeVisible();
    await page.getByTestId('link-chapters').click();
    await expect(page.getByTestId('route-from-top')).toBeVisible();
    await page.getByTestId('guides-link').click();
    await expect(page).toHaveURL(/\/guide\/zh\/cheat-sheet$/);
  });
});

test('shared links have a real page with its own preview, and players never download the pictures', async ({ page, request, baseURL }) => {
  const read = async (path: string) => {
    const html = await (await request.get(path)).text();
    const all = (re: RegExp) => [...html.matchAll(re)].map((m) => m[1]!);
    return { title: all(/<title>(.*?)<\/title>/g), image: all(/property="og:image" content="(.*?)"/g), url: all(/property="og:url" content="(.*?)"/g), scripts: all(/<script type="module"[^>]* src="(.*?)"/g) };
  };
  const home = await read('/');
  const daily = await read('/endless/daily?date=2026-12-23&vs=90&s=2');
  expect(home.title).toEqual(['Vim Path Coach: learn Vim by playing']);
  expect(home.url).toHaveLength(1);
  expect(daily.title[0]).toContain('daily set');
  // An app that opens og:url would lose the date and the friend's speed.
  expect(daily.url).toEqual([]);
  expect(daily.scripts).toEqual(home.scripts);
  for (const p of [home, daily]) {
    expect(p.image[0]).toMatch(/^https:\/\//);
    const file = await request.get(`${baseURL}/${p.image[0]!.split('/').at(-1)}`);
    expect(file.headers()['content-type']).toBe('image/png');
  }
  expect(await (await request.get('/sw.js')).text()).not.toContain('social');
  await page.goto('/endless/daily?date=2026-12-23&vs=90&s=2');
  await expect(page.getByTestId('endless-daily')).toContainText('0/25');
  await expect(page).toHaveURL(/\/endless\/daily\?date=2026-12-23&vs=90&s=2$/);
});
