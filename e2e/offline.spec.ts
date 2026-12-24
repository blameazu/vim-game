import { test, expect, clickLevel, pressKeys, readSave } from './fixtures';
import { readFileSync, writeFileSync } from 'node:fs';
import { LEVELS } from '../src/levels';
import { STAGE1_LEVELS } from '../src/levels/stage1';

// The update test rewrites dist/sw.js, so these tests must not overlap.
test.describe.configure({ mode: 'serial' });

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

test('a new version replaces the old cache and keeps progress', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  const first = LEVELS[0]!;
  await clickLevel(page, `level-${first.id}`);
  await expect(page.locator('.cm-content')).toBeFocused();
  await pressKeys(page, first.recommended.keys);
  await expect(page.getByTestId('result')).toBeVisible();
  const oldCaches: string[] = await page.evaluate(() => caches.keys());
  expect(oldCaches).toHaveLength(1);

  // Publish a "new version": the same files under a new cache name, as a new build would.
  const swPath = 'dist/sw.js';
  const original = readFileSync(swPath, 'utf8');
  writeFileSync(swPath, original.replace(/vim-path-coach-[0-9a-f]+/, 'vim-path-coach-newversion'));
  try {
    await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())!.update());
    await expect.poll(() => page.evaluate(() => caches.keys()), { timeout: 15_000 }).toEqual(['vim-path-coach-newversion']);
  } finally {
    writeFileSync(swPath, original);
  }

  await page.goto('/');
  await expect(page.getByTestId(`level-${first.id}`).locator('[data-stars]')).toHaveAttribute('data-stars', '3');
  expect((await readSave(page)).records).toHaveLength(1);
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
const HOME_CSS_BUDGET = 36_000;

test('the home screen loads within its size budget and without the editor', async ({ page }) => {
  const scripts: { url: string; size: number }[] = [];
  const code: string[] = [];
  const styles: number[] = [];
  page.on('response', async (res) => {
    if (res.request().serviceWorker()) return;
    const type = res.request().resourceType();
    if (type !== 'script' && type !== 'stylesheet') return;
    const body = await res.body();
    const size = body.length;
    if (type === 'script') {
      scripts.push({ url: res.url(), size });
      code.push(body.toString());
    }
    else styles.push(size);
  });
  await page.goto('/');
  await expect(page.getByTestId('continue')).toBeVisible();
  await page.waitForLoadState('networkidle');
  const js = scripts.reduce((n, s) => n + s.size, 0);
  const css = styles.reduce((n, s) => n + s, 0);
  console.log(`home: ${scripts.length} scripts, ${js} bytes of JS, ${css} bytes of CSS`);
  expect(scripts.map((s) => s.url).filter((u) => /editor|engine|solver|(Play|Result|Profile)Page|(Endless|Leaderboard)Screen|\/pages-|zh-TW/.test(u)), 'loaded only when needed').toEqual([]);
  // Home knows the levels by name only (src/levels/outline.ts), but for the first few, which the intro takes one from.
  // One import of src/levels brings all their texts back.
  expect(LEVELS.filter((l) => !STAGE1_LEVELS.includes(l) && code.some((c) => c.includes(l.hints[1].en))).map((l) => l.id), 'levels loaded whole').toEqual([]);
  expect(js).toBeLessThanOrEqual(HOME_JS_BUDGET);
  expect(css).toBeLessThanOrEqual(HOME_CSS_BUDGET);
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
    const named = await page.evaluate(() =>
      [...document.querySelectorAll('script[src], link[rel="modulepreload"]')].map((e) => new URL(e.getAttribute('src') ?? e.getAttribute('href')!, location.href).pathname),
    );
    expect([...new Set(loaded)].sort()).toEqual([...new Set(named)].sort());
    expect(named.some((f) => f.includes('zh-TW')), 'Chinese text only for a Chinese browser').toBe(locale === 'zh-TW');
    await context.close();
  });
}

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
