import type { Browser, BrowserContext, Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { LEVELS } from '../src/levels';
import { ACCOUNT_KEY } from '../src/core/cloud';
import { STORAGE_KEY, emptySave, type Growth } from '../src/core/storage';
import { OWNER_KEY } from '../src/core/whoPlayed';
import { SYNC_KEY, loadEndless } from '../src/core/endlessSync';
import { STORAGE_KEY as ENDLESS_KEY, readEndless, type EndlessData } from '../src/core/endlessData';
import { weekOf } from '../src/core/endlessWeeks';
import { parOf, starsFor } from '../src/core/scoring';
import { handle } from '../server/src/app';
import { sha256 } from '../server/src/crypto';
import { MemoryStore } from '../server/src/store';
import { BASE_URL, pressKeys } from './fixtures';

/**
 * Random sequences of what players do with several devices, tabs and accounts, against the real server code
 * (stage 74). After every step the saves are compared with a list of what was really played: nothing may be
 * lost, counted twice or given to somebody else. The same seed makes the same steps, though not the same
 * timing. How to run it for longer: docs/stages/74.md.
 */

export interface FuzzOptions {
  seed: number;
  steps: number;
  /** The folder of an older build that some devices start on, built for the address http://api.test. */
  old?: string | undefined;
  log?: (line: string) => void;
}

/** One finished level, as it must be found in the saves. */
interface Play {
  id: string;
  level: string;
  stars: number;
  keys: number;
  /** By the clock of the device, as in the record. */
  at: string;
  /** Real order. */
  step: number;
  /** The device knew of the reset at this step when it was played: a slow clock does not matter then. */
  after?: number;
  /** The record may be gone because the browser was full; the stars may not. */
  recordMayGo?: boolean;
}
interface Round {
  id: string;
  at: string;
  step: number;
  after?: number;
}
/** What somebody has done: levels finished and rounds of endless practice. */
interface Done {
  plays: Set<Play>;
  rounds: Set<Round>;
  /** Practice that a reset may or may not have taken: it only knows dates. */
  unsure: Set<Round>;
}
const nothing = (): Done => ({ plays: new Set(), rounds: new Set(), unsure: new Set() });
const add = (to: Done, from: Done) => {
  for (const p of from.plays) to.plays.add(p);
  for (const r of from.rounds) if (!to.unsure.has(r)) to.rounds.add(r);
  for (const r of from.unsure) {
    to.rounds.delete(r);
    to.unsure.add(r);
  }
};
const copy = (d: Done): Done => {
  const c = nothing();
  add(c, d);
  return c;
};

interface Player {
  name: string;
  password: string;
  exists: boolean;
  /** Everything that ever was theirs, reset or not: nothing else may turn up in their saves. */
  ever: Done;
  /** The newest reset of this account, by the clock of the device that made it. */
  resetAt: string;
  resetStep: number;
  /** When `resetAt` was made: with clocks that disagree, not always the last one. */
  resetAtStep: number;
  /**
   * Where it was made, if the account must hear of it: not from an older version. While nobody is signed in there,
   * it waits for this player to come back.
   */
  resetFrom: Device | null;
  /** Played without this account, and brought to it at this step: earlier resets of it are not about that. */
  joined: Map<Play | Round, number>;
  /** Everything they earned on any device, as long as nobody ever reset the account. */
  earned: Set<string>;
  /** Reset on a device without a connection: by its time it also takes what joins the account before the server hears of it. */
  resetUnsent: boolean;
}

interface Device {
  name: string;
  context: BrowserContext;
  tabs: Page[];
  clock: number;
  offline: boolean;
  full: boolean;
  old: boolean;
  account: Player | null;
  owner: Player | null;
  /** What this browser must hold now. */
  here: Done;
  /** Everything that may be in it. */
  may: Done;
  aside: Map<Player, Done>;
  /** The resets it has heard of. */
  knows: Set<number>;
  /** The server ended its session while it was offline: it hears of it when it is back. */
  ended: boolean;
}

const PLAYABLE = [0, 1, 2, 7, 11, 14, 19, 31, 37, 43, 48, 58, 66, 76, 95, 118, 129, 130].map((i) => LEVELS[i]!).filter((l) => l);
const SETTINGS = '/profile/settings';
const TYPES: Record<string, string> = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Seen {
  best: Record<string, { stars: number; keys: number }>;
  records: { levelId: string; startedAt: string }[];
  rounds: number;
  /** Weeks of endless practice that count more rounds of a command than the days of that week hold. */
  weeksTooFull: string[];
  /** XP for goals, reviews and the rest, achievements and command uses: what was once earned, sorted. */
  earned: string[];
}
const EMPTY: Seen = { best: {}, records: [], rounds: 0, weeksTooFull: [], earned: [] };

/**
 * What a device brings from long ago: its plays are gone from the records, so the game cannot count these again,
 * as it does with most of what a merge might lose.
 */
const longAgo = (name: string) =>
  JSON.stringify({ ...emptySave(), growth: { dailies: [`2026-02-01|${name}`], reviews: [`${name}|2026-02-01`], uses: {}, achieved: [`old-${name}`], quests: [`2026-W05|${name}`], kata: {} } });

/** Everything in `growth` that only grows. This week's goals are not: they change every Monday. */
function earnedIn(save: { growth?: Growth } | null): string[] {
  const g = save?.growth;
  if (!g) return [];
  const uses = Object.entries(g.uses).flatMap(([c, list]) => list.map((x) => `use ${c} ${x}`));
  return [...uses, ...(['dailies', 'reviews', 'achieved', 'quests'] as const).flatMap((k) => g[k].map((x) => `${k} ${x}`))].sort();
}

function weeksTooFull(d: EndlessData): string[] {
  const played: Record<string, number> = {};
  for (const [day, log] of Object.entries(d.log)) for (const k of ['m', 'e'] as const) played[weekOf(day) + k] = (played[weekOf(day) + k] ?? 0) + (log[k]?.r ?? 0);
  return Object.entries(d.weeks).flatMap(([week, w]) =>
    (['m', 'e'] as const).flatMap((k) => Object.entries(w[k] ?? {}).flatMap(([c, [, n]]) => (n > (played[week + k] ?? 0) ? [`${week} ${c}: ${n} of ${played[week + k] ?? 0}`] : []))),
  );
}

export async function fuzzSaves(browser: Browser, { seed, steps, old, log = () => undefined }: FuzzOptions): Promise<void> {
  const random = rng(seed);
  const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)]!;
  const chance = (p: number) => random() < p;
  const server = new MemoryStore();
  const story: string[] = [];
  const say = (line: string) => {
    story.push(line);
    log(line);
  };
  const net = { flaky: false };
  const players: Player[] = ['ada', 'bob', 'cleo'].map((name) => ({ name, password: `${name} correct horse`, exists: false, ever: nothing(), resetAt: '', resetStep: -1, resetAtStep: -1, resetFrom: null, resetUnsent: false, joined: new Map(), earned: new Set() }));
  const devices: Device[] = [];
  let step = 0;

  async function makeDevice(name: string, clock: number): Promise<Device> {
    const context = await browser.newContext({ baseURL: BASE_URL, serviceWorkers: 'block', storageState: { cookies: [], origins: [{ origin: BASE_URL, localStorage: [{ name: STORAGE_KEY, value: longAgo(name) }] }] } });
    const d: Device = { name, context, tabs: [], clock, offline: false, full: false, old: !!old && chance(0.6), account: null, owner: null, here: nothing(), may: nothing(), aside: new Map(), knows: new Set(), ended: false };
    await context.addInitScript((clock) => {
      const w = window as { clockOff?: number };
      w.clockOff ??= clock;
      const Real = Date;
      const shifted = class extends Real {
        constructor(...a: [] | [number]) {
          if (a.length) super(...a);
          else super(Real.now() + w.clockOff!);
        }
        static now() {
          return Real.now() + w.clockOff!;
        }
      };
      (globalThis as { Date: unknown }).Date = shifted;
      // The pause before the result screen is for the eye.
      const later = window.setTimeout.bind(window);
      (window as { setTimeout: unknown }).setTimeout = (f: () => void, ms?: number, ...rest: unknown[]) => later(f, ms === 600 ? 30 : ms, ...rest);
    }, clock);
    if (old)
      await context.route(`${BASE_URL}/**`, async (route) => {
        if (!d.old) return route.fallback();
        const file = path.join(old, decodeURIComponent(new URL(route.request().url()).pathname));
        const there = fs.existsSync(file) && fs.statSync(file).isFile() ? file : path.join(old, 'index.html');
        await route.fulfill({ status: 200, contentType: TYPES[path.extname(there)] ?? 'application/octet-stream', body: fs.readFileSync(there) });
      });
    await context.route('http://api.test/**', async (route) => {
      try {
        const req = route.request();
        // Not from the seed: requests come in any order, and must not change the steps.
        const luck = net.flaky ? Math.random() : 1;
        if (net.flaky) await new Promise((r) => setTimeout(r, Math.random() * 250));
        if (d.offline || luck < 0.05) return await route.abort('internetdisconnected');
        const body = req.postData();
        const res = await handle(new Request(req.url(), { method: req.method(), headers: req.headers(), ...(body ? { body } : {}) }), server, { origins: [BASE_URL], iterations: 1000 });
        // The server did it, but the answer never arrives.
        if (d.offline || (luck < 0.1 && /\/(save|scores)/.test(req.url()))) return await route.abort('internetdisconnected');
        await route.fulfill({ status: res.status, headers: Object.fromEntries(res.headers.entries()), body: res.status === 204 ? '' : await res.text() });
      } catch {
        // The page is gone.
      }
    });
    context.on('page', (page) => {
      page.on('pageerror', (e) => fail(`${name}: the page threw ${e}`));
    });
    return d;
  }

  const problems: string[] = [];
  const fail = (what: string) => {
    problems.push(what);
  };

  async function openTab(d: Device): Promise<Page> {
    const page = await d.context.newPage();
    page.setDefaultTimeout(20_000);
    await page.goto('/');
    await page.locator('main').first().waitFor();
    d.tabs.push(page);
    return page;
  }
  async function home(page: Page) {
    await page.goto('/');
    await page.locator('main').first().waitFor();
  }
  /** Move inside the open page, so what the tab has in memory counts. */
  async function go(page: Page, to: string) {
    for (let i = 0; ; i++)
      try {
        return await page.evaluate((p) => {
          history.pushState(null, '', p);
          dispatchEvent(new PopStateEvent('popstate'));
        }, to);
      } catch (e) {
        // A reset in another tab: this one is loading again.
        if (i > 20 || !String(e).includes('context was destroyed')) throw e;
        await page.locator('main').first().waitFor();
      }
  }

  async function stored(d: Device, page = d.tabs[0]!): Promise<{ save: string | null; endless: string | null; sync: string | null; account: string | null }> {
    for (let i = 0; ; i++)
      try {
        return await page.evaluate(
          ([a, b, c, e]) => ({ save: localStorage.getItem(a!), endless: localStorage.getItem(b!), sync: localStorage.getItem(c!), account: localStorage.getItem(e!) }),
          [STORAGE_KEY, ENDLESS_KEY, SYNC_KEY, ACCOUNT_KEY],
        );
      } catch (e) {
        // Another player took over in another tab: this one is loading again.
        if (i > 20) throw e;
        await page.waitForTimeout(100);
      }
  }
  const memory = (s: Awaited<ReturnType<typeof stored>>) => ({
    getItem: (k: string) => (k === ENDLESS_KEY ? s.endless : k === SYNC_KEY ? s.sync : null),
    setItem: () => undefined,
  });
  const resetOn = async (d: Device, page?: Page): Promise<{ at: string; by?: string } | undefined> => JSON.parse((await stored(d, page)).save ?? 'null')?.reset;
  async function seenOn(d: Device): Promise<Seen> {
    const s = await stored(d);
    const save = JSON.parse(s.save ?? 'null');
    const { all } = loadEndless(memory(s));
    return { best: save?.best ?? {}, records: save?.records ?? [], rounds: all.totalRounds, weeksTooFull: weeksTooFull(all), earned: earnedIn(save) };
  }
  async function seenBy(p: Player): Promise<Seen> {
    const user = await server.userByName(p.name);
    const row = user && (await server.getSave(user.id));
    if (!row) return EMPTY;
    const save = JSON.parse(row.data);
    const entries = Object.values((save.endless?.devices ?? {}) as Record<string, { data: unknown }>).map((e) => readEndless(e.data));
    return { best: save.best ?? {}, records: save.records ?? [], rounds: entries.reduce((n, e) => n + e.totalRounds, 0), weeksTooFull: entries.flatMap(weeksTooFull), earned: earnedIn(save) };
  }

  const covers = (b: { stars: number; keys: number } | undefined, p: Play) => !!b && (b.stars > p.stars || (b.stars === p.stars && b.keys <= p.keys));
  /** What is wrong with a save that must hold `must` and may hold `may`. */
  function wrong(seen: Seen, must: Done, may: Done): string[] {
    const out: string[] = [];
    const keys = new Set<string>();
    for (const r of seen.records) {
      const k = `${r.startedAt}|${r.levelId}`;
      if (keys.has(k)) out.push(`play twice in the records: ${k}`);
      keys.add(k);
    }
    for (const p of must.plays) {
      if (!covers(seen.best[p.level], p)) out.push(`lost ${show(p)}, there is ${JSON.stringify(seen.best[p.level] ?? null)}`);
      else if (!p.recordMayGo && !keys.has(p.id)) out.push(`lost the record of ${show(p)}`);
    }
    for (const [level, b] of Object.entries(seen.best))
      if (![...may.plays].some((p) => p.level === level && p.stars === b.stars && p.keys === b.keys)) out.push(`not theirs: ${level} with ${b.stars} stars and ${b.keys} keys`);
    if (seen.rounds < must.rounds.size) out.push(`lost practice: ${seen.rounds} rounds of ${must.rounds.size}`);
    if (seen.rounds > may.rounds.size + may.unsure.size) out.push(`too much practice: ${seen.rounds} rounds, at most ${may.rounds.size + may.unsure.size}`);
    for (const w of seen.weeksTooFull) out.push(`week counted twice: ${w}`);
    return out;
  }
  const bestOf = (s: Seen) =>
    Object.entries(s.best)
      .map(([level, b]) => `${level} ${b.stars}* ${b.keys}`)
      .sort()
      .join(', ');
  const show = (p: Play) => `${p.level} (step ${p.step}, ${p.stars} stars, ${p.keys} keys)`;

  /**
   * Forget what the last reset of this account took: everything from before it, and also what a device that had
   * not heard of it dated earlier, because its clock is slow. Practice only has dates.
   */
  function applyReset(done: Done, p: Player) {
    if (!p.resetAt) return;
    for (const x of done.plays) {
      const from = Math.max(x.step, p.joined.get(x) ?? 0);
      if (from < p.resetStep || (x.at < p.resetAt && x.after !== p.resetAtStep && !p.joined.has(x))) done.plays.delete(x);
    }
    for (const r of [...done.rounds]) {
      if (p.joined.has(r) && p.joined.get(r)! >= p.resetStep) continue;
      if (r.step >= p.resetStep && (r.after === p.resetAtStep || r.at.slice(0, 10) > p.resetAt.slice(0, 10))) continue;
      done.rounds.delete(r);
      if (r.step >= p.resetStep || r.at.slice(0, 10) >= p.resetAt.slice(0, 10)) done.unsure.add(r);
    }
  }

  /** Command uses are left out: past the highest step the game drops some. */
  function remember(p: Player, s: Seen) {
    if (p.resetStep < 0) for (const x of s.earned) if (!x.startsWith('use ')) p.earned.add(x);
  }
  async function check(d: Device, when: string) {
    // Storing anything new, also from the account, may push old plays out. Never stars.
    if (d.full) for (const x of d.here.plays) x.recordMayGo = true;
    if (d.account) applyReset(d.here, d.account);
    let found: string[] = [];
    for (let i = 0; i < 12; i++) {
      found = wrong(await seenOn(d), d.here, d.may);
      if (found.length === 0) return d.account && remember(d.account, await seenOn(d));
      await new Promise((r) => setTimeout(r, 150));
    }
    fail(`${d.name} ${when}: ${found.slice(0, 5).join('; ')}`);
  }
  async function checkSession(d: Device) {
    if (d.full) return;
    const a = JSON.parse((await stored(d)).account ?? 'null')?.username ?? null;
    if (a !== (d.account?.name ?? null)) fail(`${d.name}: signed in as ${a}, expected ${d.account?.name ?? null}`);
  }

  // ---- What players do ----

  async function play(d: Device, page: Page) {
    const level = d.old ? LEVELS[0]! : pick(PLAYABLE);
    const extra = Math.floor(random() * 5);
    await go(page, '/');
    await go(page, `/levels/${level.id}`);
    const game = page.locator('.cm-content:focus');
    const heardBefore = (await resetOn(d))?.at;
    /** This play may turn up or not: it was never seen in the save. */
    const maybeThis = () => {
      const keys = level.recommended.keys.length;
      for (const n of new Set([keys, keys + 2 * extra])) maybe(d, { id: `tab ${step} ${n}`, level: level.id, stars: starsFor(true, n, parOf(level)), keys: n, at: '', step });
    };
    if (!(await game.waitFor({ timeout: 2500 }).then(() => true, () => false))) {
      // Locked: the player says they know the earlier chapters.
      await go(page, '/chapters');
      // The button is not there when that choice just came from another device.
      if (await page.getByTestId(`route-start-${CHAPTER}`).click({ timeout: 3000 }).then(() => true, () => false)) say(`  ${d.name} starts at chapter ${CHAPTER}`);
      await go(page, `/levels/${level.id}`);
      if (!(await game.waitFor({ timeout: 5000 }).then(() => true, () => false))) {
        if (new URL(page.url()).pathname !== '/') throw new Error(`${level.id} does not open at ${page.url()}`);
        // A reset made on another device arrived just now, later than that choice.
        say('  = the level was closed');
        return;
      }
    }
    for (let i = 0; i < extra; i++) await pressKeys(page, ['l', 'h']);
    await pressKeys(page, level.recommended.keys);
    if (!(await page.getByTestId('result').waitFor({ timeout: 8000 }).then(() => true, () => false))) {
      // A reset made on another device arrived just now, and the level is locked again.
      if (new URL(page.url()).pathname !== '/') throw new Error(`no result for ${level.id} at ${page.url()}`);
      say('  = the level was closed');
      maybeThis();
      return;
    }
    const save = JSON.parse((await stored(d)).save!);
    const mine = new Set([...d.may.plays].map((p) => p.id));
    const r = [...save.records].reverse().find((x: { levelId: string; startedAt: string }) => x.levelId === level.id && !mine.has(`${x.startedAt}|${x.levelId}`));
    if (!r && d.full) {
      // No room at all, and the page says so: this tab still has it, and may save it later.
      say('  = only in this tab');
      for (const x of d.here.plays) x.recordMayGo = true;
      maybeThis();
      return;
    }
    if (!r && save.reset && save.reset.at !== heardBefore) {
      // It began before this device heard of a reset, on a clock behind the one that made it.
      say('  = a reset arrived during it');
      maybeThis();
      return;
    }
    if (!r) return fail(`${d.name}: ${level.id} is finished, but not in the save`);
    const p: Play = { id: `${r.startedAt}|${r.levelId}`, level: level.id, stars: r.stars, keys: r.totalKeys, at: r.startedAt, step, ...heard(d) };
    if (d.full) for (const x of [p, ...d.here.plays]) x.recordMayGo = true;
    give(d, { plays: new Set([p]), rounds: new Set(), unsure: new Set() });
    say(`  = ${show(p)} at ${p.at}`);
  }
  function maybe(d: Device, p: Play) {
    d.may.plays.add(p);
    if (!d.account) return;
    d.account.ever.plays.add(p);
    for (const e of devices) if (e.account === d.account) e.may.plays.add(p);
  }
  function give(d: Device, x: Done) {
    add(d.here, x);
    add(d.may, x);
    if (d.account) {
      add(d.account.ever, x);
      // Its other tabs and devices may show it any time.
      for (const e of devices) if (e.account === d.account) add(e.may, x);
    }
  }

  const heard = (d: Device) => (d.account && d.knows.has(d.account.resetAtStep) ? { after: d.account.resetAtStep } : {});
  async function practice(d: Device, page: Page) {
    const n = 1 + Math.floor(random() * 4);
    await go(page, '/');
    await go(page, '/endless');
    const main = page.getByTestId('endless');
    let done = 0;
    for (; done < n; done++) {
      if (await page.getByTestId('endless-again').isVisible()) break;
      await page.locator('.cm-content:focus').waitFor({ timeout: 5000 });
      const id = await main.getAttribute('data-round');
      await pressKeys(page, (await main.getAttribute('data-best'))!.split(' '));
      await page.waitForFunction((x) => document.querySelector('[data-testid=endless]')?.getAttribute('data-round') !== x || !!document.querySelector('[data-testid=endless-again]'), id, { timeout: 5000 });
    }
    const at = new Date(Date.now() + d.clock).toISOString();
    give(d, { plays: new Set(), rounds: new Set(Array.from({ length: done }, (_, i) => ({ id: `${step}.${i}`, at, step, ...heard(d) }))), unsure: new Set() });
    await go(page, '/');
  }

  async function enter(d: Device, page: Page) {
    const p = pick(players);
    const had = await seenOn(d);
    await go(page, SETTINGS);
    const wasFlaky = net.flaky;
    net.flaky = false;
    await page.getByTestId(p.exists ? 'account-tab-in' : 'account-tab-up').click();
    await page.getByTestId('account-username').fill(p.name);
    await page.getByTestId('account-password').fill(p.password);
    await page.getByTestId('account-submit').click();
    if (!p.exists) {
      p.exists = true;
      await page.getByTestId('recovery-done').click();
    }
    const asked = page.getByTestId('mixed');
    await page.getByTestId('signed-in').or(asked).first().waitFor();
    net.flaky = wasFlaky;
    const before = d.owner;
    const question = await asked.isVisible();
    const any = d.here.plays.size + d.here.rounds.size > 0;
    if (!d.old && before && before !== p && any && !question) fail(`${d.name}: ${p.name} got the progress of ${before.name} without a question`);
    if (question) {
      const bring = chance(0.35);
      await page.getByTestId(bring ? 'mixed-bring' : 'mixed-apart').click();
      await page.getByTestId('signed-in').waitFor();
      if (bring) remember(p, had);
      say(`  ${p.name} ${bring ? 'brings along' : 'keeps apart'} the progress of ${before?.name}`);
      if (!bring) {
        const aside = d.aside.get(before!) ?? nothing();
        add(aside, d.here);
        d.aside.set(before!, aside);
        d.here = nothing();
        d.may = nothing();
      }
    } else {
      remember(p, had);
      say(`  signed in as ${p.name}`);
    }
    // A reset the server has not heard of, because the device that made it is offline or its request got lost.
    const row = await server.userByName(p.name).then((u) => u && server.getSave(u.id));
    if (p.resetFrom && (row && JSON.parse(row.data).reset?.at) !== p.resetAt) {
      p.resetUnsent = true;
      say(`  the server does not know the reset of step ${p.resetAtStep} yet`);
    }
    // What was played here before is new to this account.
    // Versions before stage 74 let an earlier reset take it.
    if (d.owner !== p && !d.old && !p.resetUnsent) for (const x of [...d.here.plays, ...d.here.rounds]) p.joined.set(x, step);
    d.account = p;
    d.owner = p;
    const back = d.aside.get(p);
    if (back) {
      applyReset(back, p);
      add(d.here, back);
      d.aside.delete(p);
    }
    add(p.ever, d.may);
    add(p.ever, d.here);
    add(d.may, p.ever);
    for (const e of devices) if (e.account === p) add(e.may, p.ever);
  }

  async function leave(d: Device, page: Page) {
    await go(page, SETTINGS);
    await page.getByTestId('sign-out').click();
    await page.getByTestId('account-tab-in').waitFor();
    d.account = null;
    d.ended = false;
    // Versions before stage 64 did not remember whose progress is here.
    if (d.old && !(await page.evaluate((k) => localStorage.getItem(k), OWNER_KEY))) d.owner = null;
  }

  async function reset(d: Device, page: Page) {
    await go(page, SETTINGS);
    await page.getByTestId('reset').click();
    await page.getByTestId('confirm-yes').click();
    // Read in the same tab: another one may see it a moment later.
    const at = (await resetOn(d, page))?.at ?? new Date(Date.now() + d.clock).toISOString();
    d.here = nothing();
    if (d.account) {
      if (at > d.account.resetAt) {
        d.account.resetAt = at;
        d.account.resetAtStep = step;
        d.account.resetFrom = d.old ? null : d;
      }
      d.account.resetStep = step;
      if (d.offline) d.account.resetUnsent = true;
      d.knows.add(step);
      for (const e of devices) if (e.account === d.account) applyReset(e.here, d.account);
    } else {
      d.may = nothing();
      // The browser remembers one reset: one that was still waiting for its player to come back is forgotten.
      for (const p of players) if (p.resetFrom === d) p.resetFrom = null;
    }
  }

  /** Hours or days go by for everybody, often over midnight or into another week. Open tabs stay open. */
  async function wait() {
    const hour = 3_600_000;
    const now = Date.now() + devices[0]!.clock;
    const midnight = Math.ceil(now / (24 * hour)) * 24 * hour;
    const monday = midnight + ((8 - new Date(midnight).getUTCDay()) % 7) * 24 * hour;
    // To shortly before midnight, so that the next steps cross it, or well past it.
    const by = pick([midnight - 20_000 - now, midnight + hour - now, monday - 20_000 - now, monday + hour - now, 30 * hour]);
    if (by <= 0) return;
    for (const d of devices) {
      d.clock += by;
      await d.context.addInitScript((c) => void ((window as { clockOff?: number }).clockOff = c), d.clock);
      for (const t of d.tabs)
        for (let i = 0; ; i++)
          try {
            await t.evaluate((c) => void ((window as { clockOff?: number }).clockOff = c), d.clock);
            break;
          } catch (e) {
            // A reset in another tab: this one is loading again.
            if (i > 20) throw e;
            await t.waitForTimeout(100);
          }
    }
    say(`  ${Math.round(by / hour)} hours later: ${new Date(now + by).toISOString()}`);
  }

  /** The sign-in runs out on the server: this device is signed out when it next asks, and keeps its progress. */
  async function end(d: Device) {
    const { token } = JSON.parse((await stored(d)).account!) as { token: string };
    await server.deleteSession(await sha256(token));
    d.ended = true;
    if (!d.offline) await hearOfEnd(d);
  }
  async function hearOfEnd(d: Device) {
    if (!d.ended) return;
    for (let i = 0; i < 100; i++) {
      for (const t of d.tabs) await comeBack(t);
      if (!(await stored(d)).account) {
        d.ended = false;
        d.account = null;
        return;
      }
      await new Promise((r) => setTimeout(r, 100));
    }
    fail(`${d.name}: still signed in with a session that ended`);
  }

  async function fill(d: Device, page: Page) {
    d.full = true;
    await page.evaluate(() => {
      let i = 0;
      for (let size = 1 << 20; size >= 1; size >>= 1)
        for (;;)
          try {
            localStorage.setItem(`other-page-${i}`, 'x'.repeat(size));
            i++;
          } catch {
            localStorage.removeItem(`other-page-${i}`);
            break;
          }
    });
  }
  async function free(d: Device, page: Page) {
    d.full = false;
    await page.evaluate(() => {
      for (const k of Object.keys(localStorage)) if (k.startsWith('other-page-')) localStorage.removeItem(k);
    });
  }
  const comeBack = (page: Page) => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))).catch(() => undefined);

  async function oneStep() {
    if (chance(0.08)) {
      say(`${step} time goes by`);
      return await wait();
    }
    const d = pick(devices);
    if (d.tabs.length === 0) await openTab(d);
    const page = pick(d.tabs);
    const n = random() * 100;
    const name = `${step} ${d.name}${d.tabs.length > 1 ? `.${d.tabs.indexOf(page)}` : ''}${d.old ? ' (old)' : ''}${d.account ? ` ${d.account.name}` : ''}${d.offline ? ' offline' : ''}${d.full ? ' full' : ''}:`;
    if (d.account && !d.ended && !d.full && chance(0.05)) {
      say(`${name} the session ends`);
      await end(d);
    } else if (n < 34) {
      say(`${name} play`);
      await play(d, page);
    } else if (n < 44 && !d.full && !d.old) {
      say(`${name} practice`);
      await practice(d, page);
    } else if (n < 58 && !d.account && !d.offline && !d.full) {
      say(`${name} sign in`);
      await enter(d, page);
    } else if (n < 58 && d.account && !d.full && chance(0.6)) {
      say(`${name} sign out`);
      await leave(d, page);
    } else if (n < 62) {
      if (d.full) return;
      say(`${name} reset`);
      await reset(d, page);
    } else if (n < 72) {
      d.offline = !d.offline;
      say(`${name} ${d.offline ? 'goes offline' : 'online again'}`);
      if (!d.offline) await hearOfEnd(d);
    } else if (n < 78 && d.tabs.length < 3 && !d.old) {
      say(`${name} new tab`);
      await openTab(d);
    } else if (n < 82 && d.tabs.length > 1) {
      say(`${name} close tab`);
      d.tabs.splice(d.tabs.indexOf(page), 1);
      await page.close();
    } else if (n < 86) {
      say(`${name} reload`);
      await home(page);
    } else if (n < 90 && !d.old) {
      say(`${name} ${d.full ? 'has room again' : 'full storage'}`);
      await (d.full ? free(d, page) : fill(d, page));
    } else if (n < 94 && d.old) {
      say(`${name} the game is updated`);
      d.old = false;
      for (const t of d.tabs) await home(t);
    } else {
      say(`${name} comes back to the tab`);
      await comeBack(page);
    }
  }

  /** Everybody online, with room and the newest game: then the account and its devices must agree. */
  async function settle() {
    net.flaky = false;
    for (const d of devices) {
      if (d.tabs.length === 0) await openTab(d);
      if (d.full) {
        await free(d, d.tabs[0]!);
        // A tab may know more old plays than the full browser could keep. It stores them at its next start.
        for (const t of d.tabs) await home(t);
      }
      d.offline = false;
      await hearOfEnd(d);
      if (d.old) {
        d.old = false;
        for (const t of d.tabs) await home(t);
      }
    }
    for (const p of players) {
      const on = devices.filter((d) => d.account === p);
      if (on.length === 0) continue;
      const must = nothing();
      for (const d of on) {
        applyReset(d.here, p);
        add(must, d.here);
      }
      let found: string[] = [];
      for (let i = 0; i < 25; i++) {
        for (const d of on) for (const t of d.tabs) await comeBack(t);
        await new Promise((r) => setTimeout(r, 200));
        const cloud = await seenBy(p);
        found = wrong(cloud, must, p.ever).map((x) => `account ${p.name}: ${x}`);
        for (const d of on) {
          if (p.resetFrom?.account === p && (await resetOn(d))?.at !== p.resetAt) found.push(`${d.name} has not heard of the reset of ${p.name} at step ${p.resetAtStep}`);
          const s = await seenOn(d);
          found.push(...wrong(s, must, p.ever).map((x) => `${d.name} ${p.name}: ${x}`));
          if (s.rounds !== cloud.rounds) found.push(`${d.name} shows ${s.rounds} rounds, the account of ${p.name} has ${cloud.rounds}`);
          const gone = p.resetStep < 0 ? [...p.earned].filter((x) => !s.earned.includes(x)) : [];
          if (gone.length) found.push(`${d.name} ${p.name}: no longer earned: ${gone.slice(0, 4).join(', ')}`);
          if (s.earned.join() !== cloud.earned.join()) {
            const [a, b] = [new Set(s.earned), new Set(cloud.earned)];
            found.push(`${d.name} and the account of ${p.name} earned different things: ${[...s.earned.filter((x) => !b.has(x)), '/', ...cloud.earned.filter((x) => !a.has(x))].slice(0, 6).join(', ')}`);
          }
          if (bestOf(s) !== bestOf(cloud)) found.push(`${d.name} and the account of ${p.name} differ: ${bestOf(s)} / ${bestOf(cloud)}`);
        }
        if (found.length === 0) break;
      }
      for (const f of found.slice(0, 6)) fail(`settled: ${f}`);
      for (const d of on) {
        d.here = copy(must);
        if ((await resetOn(d))?.at === p.resetAt) d.knows.add(p.resetAtStep);
      }
    }
    for (const p of players) p.resetUnsent = false;
    for (const d of devices) await check(d, 'settled');
  }

  try {
    const hour = 3_600_000;
    for (const [name, clock] of [['laptop', 0], ['desktop', pick([0, -hour, hour, 26 * hour])], ['phone', pick([0, 0, -26 * hour, 5 * 60_000])]] as const) devices.push(await makeDevice(name, clock));
    say(`seed ${seed}: clocks ${devices.map((d) => `${d.name} ${d.clock / 60_000} min${d.old ? ' (old)' : ''}`).join(', ')}`);
    for (step = 1; step <= steps && problems.length === 0; step++) {
      net.flaky = true;
      try {
        await oneStep();
      } catch (e) {
        fail(`step ${step} stopped: ${String(e).split('\n').slice(0, 3).join(' ')}`);
      }
      for (const d of devices) {
        if (problems.length || d.tabs.length === 0) continue;
        await check(d, `after step ${step}`);
        await checkSession(d);
      }
      if (step % 15 === 0 && problems.length === 0) {
        say(`${step} settle`);
        await settle();
      }
    }
    if (problems.length === 0) await settle();
  } finally {
    for (const d of devices) await d.context.close().catch(() => undefined);
  }
  if (problems.length) throw new Error(`${problems.join('\n')}\n--- what happened\n${story.slice(-60).join('\n')}`);
}

/** The last chapter: starting there opens every level. */
const CHAPTER = Math.max(...LEVELS.map((l) => l.chapter));
