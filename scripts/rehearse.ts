/**
 * Plays the update of the live site before it happens (stage 147): two devices with a year's progress on the old version,
 * then the new server and the new site under them. Nothing may be lost, and both versions must work with what the other wrote.
 *   npx vite-node scripts/rehearse.ts <commit that is live now> [folder with its own npm ci]
 * Without a folder it makes one next to the temporary files. It fails (exit 1) when anything is wrong, and always leaves
 * what it saw in rehearsals/<time>/, also when it stops halfway. CI runs it for every release (pages.yml).
 */
import { spawn, spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium, type BrowserContext, type Page } from '@playwright/test';
import { build } from 'esbuild';
import { pressKeys } from '../e2e/fixtures';
import * as newApp from '../server/src/app';
import { MemoryStore } from '../server/src/store';
import { LEVELS } from '../src/levels';
import type { Level } from '../src/core/types';

const SITE = 6100;
const API = 6101;
const SAVE = 'vim-path-coach/save';
const ENDLESS = 'vim-path-coach/endless';
const SYNC = 'vim-path-coach/endless-sync';
const TYPES: Record<string, string> = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
/** How long one thing may take. A busy computer is slow, not wrong: nothing here waits for a fixed time instead. */
const PATIENCE = 45_000;

const [commit, given] = process.argv.slice(2);
if (!commit) throw new Error('Which version is live now? Give its commit.');
const out = resolve('rehearsals', new Date().toISOString().replace(/[:.]/g, '-'));
mkdirSync(out, { recursive: true });
let failed = 0;
const say = (line: string) => {
  console.log(line);
  appendFileSync(join(out, 'log.txt'), `${new Date().toISOString().slice(11, 19)} ${line}\n`);
};
const check = (what: string, right: boolean, more = '') => {
  if (!right) failed++;
  say(`${right ? 'ok   ' : 'FAIL '} ${what}${more && ` (${more})`}`);
  if (!right && process.env.GITHUB_ACTIONS) console.log(`::error::Rehearsal: ${what} ${more}`);
};

/** Runs a command, and keeps what it said when it fails. */
const run = (cmd: string, args: string[], cwd = '.', env: NodeJS.ProcessEnv = {}) =>
  new Promise<void>((done, stop) => {
    const p = spawn(cmd, args, { cwd, env: { ...process.env, ...env }, shell: process.platform === 'win32' });
    let said = '';
    p.stdout.on('data', (d) => (said += d));
    p.stderr.on('data', (d) => (said += d));
    p.on('close', (code) => (code === 0 ? done() : stop(new Error(`${cmd} ${args.join(' ')} failed in ${cwd}:\n${said.slice(-3000)}`))));
  });

interface Version {
  app: Pick<typeof newApp, 'handle'>;
  Store: new () => MemoryStore;
  dist: string;
  levels: readonly Level[];
}

async function versions(): Promise<{ old: Version; now: Version }> {
  let folder = given && resolve(given);
  if (!folder) {
    folder = join(mkdtempSync(join(tmpdir(), 'live-')), 'site');
    const made = folder;
    await run('git', ['worktree', 'add', '--detach', made, commit!]);
    process.on('exit', () => spawnSync('git', ['worktree', 'remove', '--force', made]));
    // The same packages need no second download.
    if (readFileSync('package-lock.json', 'utf8') === readFileSync(join(folder, 'package-lock.json'), 'utf8')) symlinkSync(resolve('node_modules'), join(folder, 'node_modules'), 'junction');
    else await run('npm', ['ci', '--ignore-scripts'], folder);
  }
  // vite-node says development, and a build made with that has no offline play.
  const env = { NODE_ENV: 'production', VITE_API_URL: `http://localhost:${API}`, SITE_URL: `http://localhost:${SITE}` };
  const builds = mkdtempSync(join(tmpdir(), 'rehearse-'));
  process.on('exit', () => rmSync(builds, { recursive: true, force: true }));
  const [before, after] = [join(builds, 'old'), join(builds, 'new')];
  await Promise.all([run('npx', ['vite', 'build', '--outDir', before], folder, env), run('npx', ['vite', 'build', '--outDir', after], '.', env)]);
  // vite-node only loads files of this project, so the live version's code becomes one plain file next to its packages.
  const bundle = resolve('node_modules/.cache', `rehearse-${process.pid}.mjs`);
  await build({
    stdin: { contents: `export { handle } from './server/src/app'; export { MemoryStore } from './server/src/store'; export { LEVELS } from './src/levels';`, resolveDir: folder, loader: 'ts' },
    bundle: true, format: 'esm', platform: 'node', outfile: bundle, logLevel: 'silent',
  });
  const code = (await import(/* @vite-ignore */ pathToFileURL(bundle).href)) as { handle: typeof newApp.handle; MemoryStore: Version['Store']; LEVELS: Level[] };
  rmSync(bundle);
  return {
    old: {
      app: code,
      Store: code.MemoryStore,
      dist: before,
      levels: code.LEVELS,
    },
    now: { app: newApp, Store: MemoryStore, dist: after, levels: LEVELS },
  };
}

/** What is out right now. A device can also be held on the old site, as a tab that stays open for days. */
const live = { site: '', held: '', app: null as unknown as Version['app'], store: null as unknown as MemoryStore };
const HELD = 'HeldBack';

createServer((req, res) => {
  const dist = req.headers['user-agent']?.includes(HELD) && live.held ? live.held : live.site;
  let file = join(dist, decodeURIComponent(new URL(req.url!, 'http://x').pathname));
  let status = 200;
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  if (!existsSync(file)) [file, status] = [join(dist, '404.html'), 404];
  res.writeHead(status, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
  res.end(readFileSync(file));
}).listen(SITE);

createServer(async (req, res) => {
  const parts: Buffer[] = [];
  for await (const part of req) parts.push(part as Buffer);
  const body = Buffer.concat(parts).toString();
  try {
    const answer = await live.app.handle(new Request(`http://localhost:${API}${req.url}`, { method: req.method!, headers: req.headers as Record<string, string>, ...(body ? { body } : {}) }), live.store, { origins: [`http://localhost:${SITE}`], iterations: 1000 });
    res.writeHead(answer.status, Object.fromEntries(answer.headers.entries()));
    res.end(answer.status === 204 ? undefined : await answer.text());
  } catch (err) {
    check('the server handles every request', false, `${req.method} ${req.url}: ${String(err)}`);
    res.writeHead(500).end();
  }
}).listen(API);

interface Save {
  records: { levelId: string; startedAt: string; keys: unknown[] }[];
  best: Record<string, { stars: number; keys: number }>;
  growth: { achieved: string[]; quests: string[]; uses: Record<string, string[]> };
}

/** Endless practice of all devices: each keeps its own rounds, and those of the others next to them. */
async function practice(page: Page): Promise<number> {
  const own = await stored<{ totalRounds: number } | null>(page, ENDLESS);
  const sync = await stored<{ others: Record<string, { data: { totalRounds: number } }> } | null>(page, SYNC);
  return [own, ...Object.values(sync?.others ?? {}).map((e) => e.data)].reduce((sum, d) => sum + (d?.totalRounds ?? 0), 0);
}

const url = (path = '') => `http://localhost:${SITE}/${path}`;
const stored = async <T>(page: Page, key: string): Promise<T> => (await page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null') as unknown, key)) as T;
const until = async (what: string, ready: () => Promise<boolean>): Promise<boolean> => {
  const end = Date.now() + PATIENCE;
  for (;;) {
    if (await ready().catch(() => false)) return check(what, true), true;
    if (Date.now() > end) return check(what, false, `not within ${PATIENCE / 1000} s`), false;
    await new Promise((done) => setTimeout(done, 100));
  }
};

/** Whether a service worker is in place. Asking for `ready` would wait forever when there is none. */
const stands = (page: Page) => page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration())?.active);

async function play(page: Page, level: Level) {
  await page.goto(url(`levels/${level.id}`));
  await page.locator('.cm-content:focus').waitFor();
  await pressKeys(page, level.recommended.keys);
  await page.getByTestId('result').waitFor();
}

async function sign(page: Page, form: 'up' | 'in') {
  await page.goto(url('profile/settings'));
  await page.getByTestId(`account-tab-${form}`).click();
  await page.getByTestId('account-username').fill('ada');
  await page.getByTestId('account-password').fill('correct horse');
  await page.getByTestId('account-submit').click();
  await page.waitForFunction(() => /token/.test(localStorage.getItem('vim-path-coach/account') ?? ''));
}

/** Everything done but the last two levels, with a record of each. */
function yearOf(levels: readonly Level[]): string {
  const done = levels.slice(0, -2);
  const from = Date.now() - 30 * 86_400_000;
  return JSON.stringify({
    version: 4,
    records: done.map((l, i) => ({
      levelId: l.id, levelVersion: l.version, startedAt: new Date(from + i * 600_000).toISOString(), keys: l.recommended.keys.map((key, t) => ({ key, t: t * 200 })),
      totalKeys: l.recommended.keys.length, stars: 3, completed: true, hintsUsed: 0,
    })),
    best: Object.fromEntries(done.map((l) => [l.id, { levelVersion: l.version, stars: 3, keys: l.recommended.keys.length }])),
    personalBest: {}, review: {}, growth: { dailies: [], reviews: [], uses: {}, achieved: [], quests: [], kata: {} },
  });
}
const PRACTICE = { v: 1, skills: Object.fromEntries(['h', 'j', 'w', 'b'].map((c) => [c, Array(12).fill({ e: 1, t: 400 })])), misses: {}, days: { '2026-12-21': 30, '2026-12-22': 31 }, sessions: [], bestStreak: 17, bestSprint: 88, bestEditSprint: 0, open: 23, editOpen: 14, totalRounds: 321 };

/** What was there before is still there. */
function kept(what: string, before: Save, after: Save) {
  const gone = before.records.filter((r) => !after.records.some((x) => x.startedAt === r.startedAt && x.levelId === r.levelId && x.keys.length === r.keys.length));
  check(`${what}: every record`, gone.length === 0, gone.length ? `${gone.length} of ${before.records.length} gone` : `${before.records.length}`);
  const worse = Object.entries(before.best).filter(([id, b]) => !after.best[id] || after.best[id].stars < b.stars || after.best[id].keys > b.keys);
  check(`${what}: every star`, worse.length === 0, worse.map(([id]) => id).slice(0, 5).join(' '));
  const lost = [...before.growth.achieved.filter((x) => !after.growth.achieved.includes(x)), ...before.growth.quests.filter((x) => !after.growth.quests.includes(x))];
  check(`${what}: what was reached`, lost.length === 0, lost.slice(0, 5).join(' '));
}

/** Pages that must open: not empty, and not the page for errors. */
async function opens(page: Page, path: string, when: string) {
  await page.goto(url(path));
  const shown = await page.locator('main, .cm-content').first().waitFor().then(() => true, () => false);
  check(`${when}: /${path} opens`, shown && !(await page.getByRole('heading', { name: 'Something went wrong' }).count()));
}

async function rehearse(old: Version, now: Version, serverFirst: boolean) {
  say(`\n== ${serverFirst ? 'the new server first, then the site' : 'the new site while the server is still the old one'}`);
  Object.assign(live, { site: old.dist, held: '', app: old.app, store: new old.Store() });
  const errors = new Set<string>();
  const [browser, heldBrowser] = await Promise.all([chromium.launch(), chromium.launch({ args: [`--user-agent=Mozilla/5.0 Chrome ${HELD}`] })]);
  const device = async (b = browser): Promise<[BrowserContext, Page]> => {
    const context = await b.newContext({ locale: 'en-US' });
    context.setDefaultTimeout(PATIENCE);
    context.on('page', (p) => {
      p.on('pageerror', (e) => errors.add(`uncaught: ${String(e)}`));
      p.on('console', (m) => m.type() === 'error' && errors.add(`${m.text()} ${m.location().url}`));
    });
    return [context, await context.newPage()];
  };
  const newServer = () => {
    // The rows stay; only the code around them is another.
    live.store = Object.assign(new now.Store(), live.store);
    live.app = now.app;
  };
  const [context, page] = await device();
  const [, other] = await device(heldBrowser);
  try {
    // The old version.
    await page.goto(url('icon.svg')); // No game is open here that could write over it.
    await page.evaluate(([k, v, e, p]) => (localStorage.setItem(k!, v!), localStorage.setItem(e!, p!)), [SAVE, yearOf(old.levels), ENDLESS, JSON.stringify(PRACTICE)]);
    await page.goto(url());
    if (!(await until('the old version is stored for offline play', () => stands(page)))) return;
    await sign(page, 'up');
    for (const l of old.levels.slice(-2)) await play(page, l);
    await other.goto(url());
    await sign(other, 'in');
    const all = async (p: Page) => old.levels.every((l) => p && l) && Object.keys((await stored<Save>(p, SAVE)).best).length >= old.levels.length;
    await until('a second device gets the progress', () => all(other));

    // The server changes under the old site.
    if (serverFirst) {
      newServer();
      await play(page, old.levels[60]!);
      await play(other, old.levels[70]!);
      await page.goto(url());
      await until('the old site syncs with the new server', async () => (await stored<Save>(page, SAVE)).records.some((r) => r.levelId === old.levels[70]!.id && Date.now() - Date.parse(r.startedAt) < 600_000));
    }
    const before = await stored<Save>(page, SAVE);
    const practised = await practice(page);
    check('the old version has the endless practice', practised === PRACTICE.totalRounds, `${practised} rounds`);

    // The new site.
    live.held = old.dist;
    live.site = now.dist;
    const start = /assets\/index-[^"]+\.js/.exec(readFileSync(join(now.dist, 'index.html'), 'utf8'))![0];
    await until('a reload gives the new version', async () => {
      await page.goto(url());
      return (await page.content()).includes(start);
    });
    await page.getByTestId('continue').waitFor();
    kept('after the update', before, await stored<Save>(page, SAVE));
    check('after the update: endless practice', (await practice(page)) === practised, `${await practice(page)} rounds`);
    for (const path of ['chapters', 'profile', 'profile/records', 'endless', 'leaderboard', 'windows', 'before-dark', 'real-vim']) await opens(page, path, 'new version');

    // What is new can be played, and an old level still can.
    const added = now.levels.filter((l) => !old.levels.some((o) => o.id === l.id));
    say(`      new levels: ${added.map((l) => l.id).join(' ') || 'none'}`);
    for (const l of [...added, now.levels[3]!]) await play(page, l);
    const after = await stored<Save>(page, SAVE);
    check('every level is finished', now.levels.every((l) => after.best[l.id]), now.levels.filter((l) => !after.best[l.id]).map((l) => l.id).slice(0, 5).join(' '));

    // A device that still has the old site: it gets what the new one wrote, and takes nothing away.
    await play(other, old.levels[5]!);
    await other.goto(url('profile'));
    await until('the old site takes the progress of the new one', async () => {
      const save = await stored<Save>(other, SAVE);
      return added.every((l) => save.best[l.id]) && !(await other.getByRole('heading', { name: 'Something went wrong' }).count());
    });
    await page.goto(url());
    await until('the new site hears of the play on the old one', async () => (await stored<Save>(page, SAVE)).records.filter((r) => r.levelId === old.levels[5]!.id).length > before.records.filter((r) => r.levelId === old.levels[5]!.id).length);
    kept('after an old device synced', after, await stored<Save>(page, SAVE));

    // Without a connection.
    await until('the new version is stored for offline play', () => page.evaluate(async (file) => !!(await caches.match(new URL(file, location.origin).href, { ignoreVary: true })), start));
    await context.setOffline(true);
    for (const path of ['', 'profile/settings', 'endless']) await opens(page, path, 'offline');
    await play(page, now.levels[9]!);
    check('offline: a level can be finished', true);
    await context.setOffline(false);

    // A device that starts from nothing gets all of it from the server.
    if (!serverFirst) newServer();
    const [, third] = await device();
    await third.goto(url());
    await sign(third, 'in');
    await until('a new device gets everything', async () => Object.keys((await stored<Save>(third, SAVE)).best).length >= now.levels.length && (await practice(third)) === practised);
    kept('on a new device', after, await stored<Save>(third, SAVE));

    // An older server does not know new levels; offline, the server and pages cannot be reached.
    const usual = (e: string) => /ERR_INTERNET_DISCONNECTED|404 \(Not Found\) http:\/\/localhost:6100\//.test(e) || (!serverFirst && /status of 40[04].*localhost:6101\/(leaderboard|scores)/.test(e));
    const odd = [...errors].filter((e) => !usual(e));
    check('no errors in the console', odd.length === 0, odd.slice(0, 5).join(' | '));
  } catch (err) {
    check('the rehearsal runs to its end', false, String(err).split('\n').slice(0, 6).join(' '));
    for (const [name, p] of [['device', page], ['old-device', other]] as const) {
      await p.screenshot({ path: join(out, `${serverFirst ? 'server-first' : 'site-first'}-${name}.png`), timeout: 5000 }).catch(() => {});
      say(`      ${name} is at ${p.url()}`);
    }
    say(`      console: ${[...errors].join(' | ')}`);
  } finally {
    await Promise.all([browser.close(), heldBrowser.close()]);
  }
}

try {
  const { old, now } = await versions();
  await rehearse(old, now, true);
  await rehearse(old, now, false);
} catch (err) {
  check('the rehearsal can start', false, String(err));
}
say(`\n${failed ? `${failed} things are wrong` : 'Nothing was lost'}. This is also in ${out}`);
process.exit(failed ? 1 : 0);
