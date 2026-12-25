import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import type { AddressInfo } from 'node:net';
import type { Page } from '@playwright/test';
import { test, expect, pressKeys, readSave, saveWith } from './fixtures';
import { LEVELS } from '../src/levels';

// A new version arrives while the game is open (stage 112). A small server of our own plays GitHub Pages: it gives
// one built version, then another with other file names, or stops answering.
const TYPES: Record<string, string> = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
let folder: string;
let server: Server;
let base: string;
let site: { version: 'v1' | 'v2'; page?: 'v1' | 'v2'; trouble?: 'silent' | 503 };

/** The same game as another build would name it: every built file gets a new name, everywhere it is written. */
function rename(dir: string) {
  const again = (s: string) => s.replace(/-([\w-]{8})\.(js|css)\b/g, '-$1v2.$2').replace(/NAME \+ '\w+/, '$&v2');
  for (const name of readdirSync(dir, { recursive: true, encoding: 'utf8' })) {
    const file = join(dir, name);
    if (!statSync(file).isFile() || !/\.(js|css|html)$/.test(name)) continue;
    let text = again(readFileSync(file, 'utf8'));
    const inline = /<script>([\s\S]*?)<\/script>/.exec(text)?.[1];
    if (inline) text = text.replace(/'sha256-[^']+'/, `'sha256-${createHash('sha256').update(inline).digest('base64')}'`);
    writeFileSync(file, text);
    if (again(name) !== name) renameSync(file, join(dir, again(name)));
  }
}

test.beforeAll(async () => {
  folder = mkdtempSync(join(tmpdir(), 'vim-update-'));
  for (const v of ['v1', 'v2']) cpSync('dist', join(folder, v), { recursive: true });
  rename(join(folder, 'v2'));
  server = createServer((req, res) => {
    if (site.trouble === 'silent') return;
    if (site.trouble) return void res.writeHead(site.trouble).end('busy');
    const path = decodeURIComponent(req.url!.split('?')[0]!);
    const isPage = !extname(path);
    const root = join(folder, isPage ? (site.page ?? site.version) : site.version);
    const file = [join(root, path), join(root, `${path}.html`), join(root, path, 'index.html')].find((f) => existsSync(f) && statSync(f).isFile());
    // GitHub Pages gives a level's address with status 404, which the console calls an error.
    res.writeHead(file || isPage ? 200 : 404, { 'Content-Type': TYPES[extname(file ?? '404.html')] ?? 'application/octet-stream', 'Cache-Control': 'max-age=0' });
    res.end(readFileSync(file ?? join(root, '404.html')));
  });
  await new Promise<void>((done) => server.listen(0, () => done()));
  base = `http://localhost:${(server.address() as AddressInfo).port}`;
});
test.afterAll(() => {
  server.closeAllConnections();
  server.close();
  rmSync(folder, { recursive: true, force: true });
});
test.beforeEach(() => {
  site = { version: 'v1' };
});

const versionOf = (page: Page) => page.evaluate(() => (/v2\.js$/.test(document.querySelector<HTMLScriptElement>('script[type=module][src]')!.src) ? 'v2' : 'v1'));
/** How many versions are stored; 0 while one is still on its way. */
const stored = (page: Page) =>
  page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    return reg.installing || reg.waiting || reg.active?.state !== 'activated' ? 0 : (await caches.keys()).length;
  });
const starts = (page: Page) => page.evaluate(() => performance.timeOrigin);

/** Open the game as a player who was here before: the whole version is stored. */
async function visit(page: Page, path = '/', finished = 12) {
  await page.goto(`${base}/icon.svg`);
  await page.evaluate(([key, save]) => localStorage.setItem(key!, save!), ['vim-path-coach/save', saveWith(finished)]);
  await page.goto(`${base}/`);
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  if (path !== '/') await page.goto(base + path);
}
/** Another tab gets the new version, and the service worker with it. */
async function newVersion(page: Page) {
  site.version = 'v2';
  const other = await page.context().newPage();
  await other.goto(`${base}/`);
  await expect.poll(() => stored(other)).toBe(2);
  // Every tab hears of it.
  await other.waitForTimeout(500);
  await other.close();
  await page.bringToFront();
}
const show = (page: Page, state: 'visible' | 'hidden') =>
  page.evaluate((s) => {
    Object.defineProperty(document, 'visibilityState', { value: s, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  }, state);
const later = (page: Page, hours: number) =>
  page.evaluate((ms) => {
    const now = Date.now;
    Date.now = () => now() + ms;
  }, hours * 3_600_000);

test('in a level: the last hint and the result still work, and the next level is in the new version', async ({ page }) => {
  const level = LEVELS[12]!;
  await visit(page, `/levels/${level.id}`);
  await expect(page.locator('.cm-content')).toBeFocused();
  await pressKeys(page, level.recommended.keys.slice(0, 1));
  await newVersion(page);
  await page.waitForTimeout(500);
  expect(await versionOf(page), 'a level in progress is left alone').toBe('v1');
  await expect(page.getByTestId('key-count')).toHaveText('1');
  for (let i = 0; i < 4; i++) await page.keyboard.press('F4');
  await expect(page.locator('main')).toContainText('All the keys from here');
  await pressKeys(page, level.recommended.keys.slice(1));
  await expect(page.getByTestId('result')).toBeVisible();
  expect(await versionOf(page)).toBe('v1');
  await page.getByTestId('next').click();
  await expect.poll(() => versionOf(page).catch(() => '')).toBe('v2');
  await expect(page.getByTestId('game')).toHaveAttribute('data-level', LEVELS[13]!.id);
  await expect(page.locator('.cm-content')).toBeFocused();
  expect((await readSave(page)).best[level.id]).toBeTruthy();
});

test('leaving a level half way: the play is kept, and home is the new version', async ({ page }) => {
  await visit(page);
  await page.getByTestId('continue').click();
  await expect(page.locator('.cm-content')).toBeFocused();
  await pressKeys(page, LEVELS[12]!.recommended.keys.slice(0, 1));
  await newVersion(page);
  await page.goBack();
  await expect.poll(() => versionOf(page).catch(() => '')).toBe('v2');
  await expect(page.getByTestId('continue')).toBeVisible();
  expect((await readSave(page)).records.at(-1)).toMatchObject({ levelId: LEVELS[12]!.id, completed: false, totalKeys: 1 });
});

test('endless practice goes on in the old version, with its numbers, until the player leaves it', async ({ page }) => {
  await visit(page, '/endless');
  await expect(page.locator('.cm-content')).toBeFocused();
  await newVersion(page);
  await page.keyboard.press('j');
  await show(page, 'hidden');
  await page.waitForTimeout(500);
  expect(await versionOf(page)).toBe('v1');
  await show(page, 'visible');
  await page.getByTestId('nav-select').click();
  await expect.poll(() => versionOf(page).catch(() => '')).toBe('v2');
});

test('a tab open for hours finds the new version by itself, and starts again only while nobody looks', async ({ page }) => {
  await visit(page);
  await later(page, 5);
  site.version = 'v2';
  await show(page, 'visible');
  await expect.poll(() => stored(page)).toBe(2);
  await page.waitForTimeout(500);
  expect(await versionOf(page), 'not in front of the player').toBe('v1');
  await show(page, 'hidden');
  await expect.poll(() => versionOf(page).catch(() => '')).toBe('v2');
  await expect(page.getByTestId('continue')).toBeVisible();
  // Once is enough.
  const start = await starts(page);
  await page.waitForTimeout(500);
  await show(page, 'hidden');
  await page.waitForTimeout(500);
  expect(await starts(page)).toBe(start);
});

test('a form that is half filled in stays', async ({ page }) => {
  await visit(page, '/chapters');
  await page.locator('main input').first().fill('delete');
  await newVersion(page);
  await show(page, 'hidden');
  await page.waitForTimeout(500);
  expect(await versionOf(page)).toBe('v1');
  await expect(page.locator('main input').first()).toHaveValue('delete');
});

test('connected, but the server does not answer or is in trouble: the stored game opens', async ({ page }) => {
  await visit(page);
  for (const trouble of ['silent', 503] as const) {
    site.trouble = trouble;
    await page.goto(`${base}/levels/${LEVELS[3]!.id}`);
    await expect(page.locator('.cm-content')).toBeFocused();
  }
});

test('only the version before stays stored; older ones, and those from before stage 112, go', async ({ page }) => {
  await visit(page);
  const mine = await page.evaluate(async () => {
    const [name] = await caches.keys();
    await caches.delete(name!);
    for (const n of ['vim-path-coach-abc', 'vim-path-coach-2-older', name!, 'another-project']) await caches.open(n);
    return name!;
  });
  site.version = 'v2';
  await page.goto(`${base}/`);
  await expect.poll(async () => (await page.evaluate(() => caches.keys())).sort()).toEqual(['another-project', mine, `${mine}v2`].sort());
});

test('in the middle of a deploy, the old page is never stored with the new files', async ({ page }) => {
  await visit(page);
  // Firefox logs files that are still on their way when the page is left.
  await page.waitForLoadState('networkidle');
  site = { version: 'v2', page: 'v1' };
  const failed = await page.evaluate(async () => {
    const reg = (await navigator.serviceWorker.getRegistration())!;
    await reg.update();
    const next = reg.installing!;
    return new Promise((done) => next.addEventListener('statechange', () => done(next.state)));
  });
  expect(failed).toBe('redundant');
  expect(await stored(page)).toBe(1);
  site.trouble = 503;
  await page.goto(`${base}/`);
  await expect(page.getByTestId('continue')).toBeVisible();
  expect(await versionOf(page)).toBe('v1');
  await page.waitForLoadState('networkidle');
  // The rest of the deploy arrives.
  site = { version: 'v2' };
  await page.goto(`${base}/`);
  await expect.poll(() => stored(page)).toBe(2);
  await page.waitForLoadState('networkidle');
  site.trouble = 503;
  await page.goto(`${base}/`);
  await expect(page.getByTestId('continue')).toBeVisible();
  expect(await versionOf(page)).toBe('v2');
});

test('settings say that the game is stored, and offer to install it when the browser can', async ({ page }) => {
  await visit(page, '/profile/settings');
  await expect(page.getByTestId('offline-ready')).toContainText('works without a connection');
  await page.evaluate(() => {
    const e = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt: async () => void document.body.setAttribute('data-asked', '1') });
    window.dispatchEvent(e);
  });
  await page.getByTestId('install').click();
  await expect(page.locator('body')).toHaveAttribute('data-asked', '1');
  await expect(page.getByTestId('install')).toHaveCount(0);
});
