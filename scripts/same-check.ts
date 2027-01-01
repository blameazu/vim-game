/**
 * Shows that moving code changed nothing a player can notice (stage 94). Run it before and after, on the same
 * machine, then compare:
 *   npx vite-node scripts/same-check.ts old.json
 *   npx vite-node scripts/same-check.ts new.json
 *   npx vite-node scripts/same-check.ts --diff old.json new.json
 * "editor" runs random commands and every level's paths through the editor, and keeps the text, cursor and mode
 * after each key. "screens" plays the levels and endless practice with mistakes, and keeps what is on the page,
 * the sounds, the stored data and the address after each key, and a picture now and then.
 * Second argument: editor, screens or all. Third: how many random editor runs. PICTURES=folder keeps the pictures. Time and chance are fixed.
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium, type Browser, type Page } from '@playwright/test';
import { createServer } from 'vite';
import { STORAGE_KEY as ENDLESS_KEY, EDIT_LADDER, LADDER, emptyEndless } from '../src/core/endless';
import { parseKeys } from '../src/core/keys';
import { STORAGE_KEY } from '../src/core/storage';
import type { Key, Level } from '../src/core/types';
import { LEVELS, TASKS } from '../src/levels';
import { KATA_TEXTS, rng } from '../src/levels/kata';
import { MORE_TEXTS } from '../src/levels/endlessTexts';

interface Result {
  /** Each step of each run: the ids of the pieces of what was there. */
  runs: Record<string, { step: string; parts: Record<string, string> }[]>;
  pieces: Record<string, string>;
}

const [first, second, third] = process.argv.slice(2);

if (first === '--diff') {
  const [a, b] = [second!, third!].map((f) => JSON.parse(readFileSync(f, 'utf8')) as Result) as [Result, Result];
  let steps = 0;
  let bad = 0;
  for (const name of new Set([...Object.keys(a.runs), ...Object.keys(b.runs)])) {
    const [x, y] = [a.runs[name] ?? [], b.runs[name] ?? []];
    steps += Math.max(x.length, y.length);
    // Only the first difference of a run: what follows is mostly its result.
    for (let i = 0; i < Math.max(x.length, y.length); i++) {
      const keys = new Set([...Object.keys(x[i]?.parts ?? {}), ...Object.keys(y[i]?.parts ?? {})]);
      const part = x[i]?.step !== y[i]?.step ? 'step' : [...keys].find((k) => x[i]!.parts[k] !== y[i]!.parts[k]);
      if (!part) continue;
      if (bad++ < 15) {
        const text = (r: Result, s: Result['runs'][string][number] | undefined) => (part === 'step' ? (s?.step ?? 'nothing') : (r.pieces[s!.parts[part]!] ?? 'nothing'));
        const [old, now] = [text(a, x[i]), text(b, y[i])];
        let at = 0;
        while (at < old.length && old[at] === now[at]) at++;
        const near = (s: string) => s.slice(Math.max(0, at - 60), at + 120);
        console.log(`${name}, step ${i} (${x[i]?.step ?? y[i]?.step}), ${part}\n  old: ${near(old)}\n  new: ${near(now)}`);
      }
      break;
    }
  }
  console.log(`${Object.keys(a.runs).length} runs, ${steps} steps, ${bad} runs differ`);
  process.exit(bad || steps === 0 ? 1 : 0);
}

const out = first ?? 'same-check.json';
const what = second ?? 'all';
const editorRuns = Number(third ?? 6000);
const result: Result = { runs: {}, pieces: {} };
const keep = (text: string): string => {
  const id = createHash('sha256').update(text).digest('base64url').slice(0, 12);
  result.pieces[id] = text;
  return id;
};

const server = await createServer({ logLevel: 'error', server: { port: Number(process.env.E2E_PORT ?? 5399), strictPort: true } });
await server.listen();
const BASE = server.resolvedUrls!.local[0]!;
const browser = await chromium.launch();
/** Bytes of each source file that ran at least once. */
const covered = new Map<string, Uint8Array>();
const sources = new Map<string, string>();
const WATCHED = /\/src\/(editor|ui)\/[\w/]+\.tsx?/;

async function measured(page: Page, run: () => Promise<void>): Promise<void> {
  await page.coverage.startJSCoverage({ resetOnNavigation: false });
  await run();
  for (const e of await page.coverage.stopJSCoverage()) {
    const file = WATCHED.exec(e.url)?.[0];
    if (!file || !e.source) continue;
    sources.set(file, e.source);
    const here = new Uint8Array(e.source.length).fill(1);
    // Inner ranges come after the ones around them.
    for (const f of e.functions) for (const r of f.ranges) here.fill(r.count > 0 ? 1 : 0, r.startOffset, r.endOffset);
    const all = covered.get(file) ?? new Uint8Array(e.source.length);
    here.forEach((v, i) => (all[i]! |= v));
    covered.set(file, all);
  }
}

/** Every command the game teaches, as keys: counts, operators with motions, letters after f and r, text after i. */
function randomKeys(random: () => number, text: readonly string[], length: number): Key[] {
  const pick = <T>(xs: readonly T[]) => xs[Math.floor(random() * xs.length)]!;
  const letter = () => pick([...(text.filter(Boolean).join('') || 'x')]);
  const word = () => pick(text.join(' ').match(/\w+/g) ?? ['x']);
  const motion = (): string =>
    random() < 0.2
      ? pick(['f', 'F', 't', 'T']) + letter()
      : random() < 0.1
        ? `${pick(['/', '?'])}${word()}<CR>`
        : pick(['h', 'j', 'k', 'l', 'w', 'b', 'e', 'W', 'B', 'E', 'ge', 'gE', '0', '^', '$', '_', '+', '-', 'gg', 'G', '{', '}', '%', ';', ',', 'n', 'N', '*', '#', '`a', "'a", '<C-d>', '<C-u>', '<C-o>', '<C-i>', 'gd', '3|']);
  const object = () => pick(['i', 'a']) + pick(['w', 'W', '"', "'", '`', '(', ')', '[', '{', '}', '<', 't', 'p', 'b', 'B']);
  const typed = () => pick(['x', 'ab', 'a b', '(', 'one<CR>two', 'q<BS>r', '<BS><BS>', '<C-r>0', '<C-r>"', '']) + '<Esc>';
  const count = () => (random() < 0.2 ? String(2 + Math.floor(random() * 4)) : '');
  const register = () => (random() < 0.12 ? `"${pick(['a', 'b', 'A', '0', '+', '_'])}` : '');
  const command = (): string => {
    const r = random();
    if (r < 0.3) return count() + motion();
    if (r < 0.5) {
      const op = pick(['d', 'c', 'y', '>', '<', '=', 'gU', 'gu', 'g~']);
      const target = random() < 0.4 ? object() : random() < 0.25 ? op.at(-1)! : count() + motion();
      return register() + count() + op + target + (op === 'c' ? typed() : '');
    }
    if (r < 0.6) return count() + pick(['i', 'a', 'I', 'A', 'o', 'O', 's', 'S', 'C']) + typed();
    if (r < 0.74) return register() + count() + pick(['x', 'X', 'p', 'P', 'J', 'D', 'Y', '~', '.', `r${letter()}`, 'u', 'u', '<C-r>', '<C-a>', '<C-x>', 'ma']);
    if (r < 0.87) {
      const inside = Array.from({ length: 1 + Math.floor(random() * 3) }, () => (random() < 0.3 ? object() : count() + motion())).join('');
      return pick(['v', 'V', '<C-v>']) + inside + pick(['d', 'y', `c${typed()}`, '>', '<', '=', '~', 'U', 'u', 'J', 'p', 'P', 'x', 'o', 'D', 'X', 'Y', `r${letter()}`, `I${typed()}`, `A${typed()}`, `$A${typed()}`, '<Esc>', `:s/${word()}/new/<CR>`, `:sort<CR>`]);
    }
    if (r < 0.91) return `qa${command()}${command()}q${count()}@a${random() < 0.4 ? '@@' : ''}`;
    if (r < 0.93) return pick(['gv', '<Esc>', 'gn', 'dgn', `cgn${typed()}`]);
    const pattern = pick([word(), '\\w\\+', '^ *', '\\<a', '[a-c]', '$', 'nothing here']);
    return pick([`:s/${pattern}/new/<CR>`, `:s/${pattern}/&&/g<CR>`, `:%s/${pattern}/N/g<CR>`, `:%s/${pattern}/N/gc<CR>yynyq`, `:%s/${pattern}/N/c<CR>a`, `:g/${pattern}/d<CR>`, `:v/${pattern}/d<CR>`, `:g/${pattern}/normal A;<CR>`, ':2<CR>', ':sort<CR>', ':2,3d<CR>', ':noh<CR>', ':zz<CR>', ':wq<CR>', '/<Esc>', '/zzz<CR>', ':x<BS><BS>']);
  };
  let keys = '';
  while (parseKeys(keys).length < length) keys += command();
  return parseKeys(keys);
}

async function editor(): Promise<void> {
  const random = rng(84);
  const texts = [...KATA_TEXTS, ...MORE_TEXTS, ...LEVELS.map((l) => l.text), ['<ul>', '  <li class="a">one</li>', '  <li>two</li>', '</ul>'], [''], ['a'], ['', '', 'x', '']];
  const cases: { name: string; setup: object; keys: Key[] }[] = [];
  for (const l of [...LEVELS, ...TASKS]) {
    const setup = { text: l.text, start: l.start, editable: l.kind === 'edit', ...(l.kind === 'edit' ? { undoFrom: l.undoFrom, history: l.history, before: l.before, clipboard: l.clipboard } : {}) };
    cases.push({ name: `path ${l.id}`, setup, keys: l.recommended.keys }, { name: `best ${l.id}`, setup, keys: l.best.keys });
  }
  for (let i = 0; i < editorRuns; i++) {
    const text = texts[Math.floor(random() * texts.length)]!;
    const line = Math.floor(random() * text.length);
    const setup = { text, start: { line, ch: Math.floor(random() * Math.max(1, text[line]!.length)) }, editable: random() < 0.95, clipboard: 'from another app' };
    cases.push({ name: `random ${i}`, setup, keys: randomKeys(random, text, 18) });
  }
  const page = await browser.newPage();
  await measured(page, async () => {
    await page.goto(`${BASE}harness.html`);
    await page.waitForFunction(() => document.title === 'harness ready');
    for (let i = 0; i < cases.length; i += 100) {
      const part = cases.slice(i, i + 100);
      const frames = await page.evaluate((cs) => cs.map((c) => (window as any).record(c.setup, c.keys).map((f: unknown) => JSON.stringify(f)) as string[]), part);
      part.forEach((c, k) => {
        result.runs[c.name] = frames[k]!.map((f, n) => ({ step: n === 0 ? `start ${JSON.stringify(c.setup)}` : `${n} ${c.keys.slice(0, n).join('')}`, parts: { frame: keep(f) } }));
      });
    }
  });
  await page.close();
}

const PRESS: Record<string, string> = { '<Esc>': 'Escape', '<CR>': 'Enter', '<Space>': 'Space', '<BS>': 'Backspace' };
const pressable = (k: Key) => PRESS[k] ?? k.replace(/^<C-(.)>$/, 'Control+$1');

/** Things players press by mistake, or for the game itself. */
const SLIPS = ['ArrowLeft', 'ArrowDown', 'Control+z', 'Control+c', 'Control+s', 'Backspace', 'Escape', 'Tab', 'Delete', 'F5', 'F4', ':', 'q', 'u', 'x', 'Z', 'i', 'j', 'k', 'l', 'w', 'e', 'Enter', 'a', '/', '0', '9', 'V'].filter((k) => k !== 'F5');

/** One browser window in which time only passes when told to, and chance is always the same. */
class Player {
  private steps: Result['runs'][string] = [];
  private opened = 0;
  constructor(
    readonly page: Page,
    readonly name: string,
  ) {
    result.runs[name] = this.steps;
  }

  static async open(b: Browser, name: string, locale: string, stored: Record<string, unknown>): Promise<Player> {
    const context = await b.newContext({ locale, viewport: { width: 1100, height: 900 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
    const page = await context.newPage();
    const player = new Player(page, name);
    page.on('pageerror', (e) => player.steps.push({ step: 'page error', parts: { error: keep(String(e)) } }));
    await page.clock.install({ time: new Date('2026-12-24T12:00:00Z') });
    await page.addInitScript((data) => {
      // The game takes the time while it loads too, for its dice and its clocks: until "loaded" it is on the hour.
      const [now, perf, RealDate] = [Date.now.bind(Date), performance.now.bind(performance), Date];
      const hour = 3_600_000;
      const still = (t: number) => ((window as any).__loaded ? t : Math.floor(t / hour) * hour);
      performance.now = () => still(perf());
      (window as any).Date = class extends RealDate {
        constructor(...args: []) {
          super(...((args.length ? args : [still(now())]) as []));
        }
        static override now = () => still(now());
      };
      let seed = 84;
      Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      if (!sessionStorage.getItem('seeded')) for (const [k, v] of Object.entries(data)) localStorage.setItem(k, JSON.stringify(v));
      sessionStorage.setItem('seeded', '1');
      // Every sound as the numbers it is made of.
      const log: string[] = ((window as any).__sounds = []);
      const param = (n: string) => ({ value: 0, setValueAtTime: (v: number) => log.push(`${n} ${v}`), exponentialRampToValueAtTime: (v: number) => log.push(`${n} to ${v}`), linearRampToValueAtTime: (v: number) => log.push(`${n} to ${v}`) });
      const node = (extra: object) => ({ connect: (x: unknown) => x, disconnect: () => {}, start: () => {}, stop: () => {}, addEventListener: () => {}, ...extra });
      (window as any).AudioContext = class {
        state = 'running';
        currentTime = 0;
        sampleRate = 100;
        destination = node({});
        resume = async () => {};
        createGain = () => node({ gain: param('gain') });
        createDynamicsCompressor = () => node({});
        createOscillator = () => node({ frequency: param('hz'), detune: param('detune'), type: '' });
        createBiquadFilter = () => node({ frequency: param('band'), Q: param('q'), type: '' });
        createBufferSource = () => node({ playbackRate: param('rate'), buffer: null });
        createBuffer = (_: number, n: number) => ({ getChannelData: () => new Float32Array(n) });
      };
    }, stored);
    return player;
  }

  async goto(path: string, ready = '.cm-content'): Promise<void> {
    // While the page loads, its clock runs. Then it stops, always at the same time.
    if (this.opened > 0) await this.page.clock.resume();
    await this.page.goto(BASE + path);
    await this.page.locator(ready).first().waitFor();
    // The result page loads when a level ends, in real time: have it there before.
    // As text, since the tool running this script would rewrite an import() in a function.
    await this.page.evaluate(`Promise.all(['ResultPage', 'Home'].map((f) => import('/src/ui/' + f + '.tsx')))`);
    await this.page.clock.pauseAt(new Date(Date.UTC(2026, 11, 24, 13 + this.opened++)));
    await this.page.evaluate('window.__loaded = true');
    await this.note(`open ${path}`);
  }

  /** Let `ms` pass, then keep everything there is to see, hear and find again. */
  async note(step: string, ms = 40): Promise<void> {
    await this.page.clock.runFor(ms);
    const parts = await this.page.evaluate(async () => {
      // React finishes its work in messages of its own, which the stopped clock does not hold back.
      for (let i = 0; i < 12; i++) await new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); });
      // Names that only count which style sheet or component came first.
      const plain = (s: string) => s.replace(/localhost:\d+/g, 'localhost').replace(/ͼ[\w]+/g, 'ͼ').replace(/([:«_])r[\da-z]+([:»_])/g, '$1r$2');
      const found: Record<string, string> = {};
      const main = document.querySelector('main');
      [...(main?.children ?? [])].forEach((el, i) => (found[`main > ${i}`] = plain(el.outerHTML)));
      const shell = main?.cloneNode(false) as Element | undefined;
      const active = document.activeElement;
      const sounds = (window as any).__sounds as string[];
      const all = {
        ...found,
        main: shell?.outerHTML ?? 'none',
        inputs: [...document.querySelectorAll('input, textarea')].map((x) => (x as HTMLInputElement).value).join('|'),
        focus: plain(`${active?.tagName} ${active?.className} ${active?.getAttribute('data-testid')}`),
        address: location.pathname + location.search + ' ' + document.title,
        sounds: sounds.splice(0).join(', '),
      } as Record<string, string>;
      for (const k of Object.keys(localStorage)) all[`stored ${k}`] = localStorage.getItem(k)!;
      return all;
    });
    this.steps.push({ step, parts: Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, keep(v)])) });
  }

  async press(key: string, ms = 40): Promise<void> {
    await this.page.keyboard.press(key);
    await this.note(key, ms);
  }

  async click(testId: string, ms = 40): Promise<void> {
    const at = this.page.getByTestId(testId).first();
    if (!(await at.isVisible()) || !(await at.isEnabled())) return this.note(`no ${testId}`);
    await at.click();
    await this.note(`click ${testId}`, ms);
  }

  /** Back into the editor, when there is one: a slip can finish a level, and a set can be over. */
  async focus(): Promise<boolean> {
    const at = this.page.locator('.cm-content');
    if (!(await at.count())) return false;
    await at.focus();
    return true;
  }

  async picture(): Promise<void> {
    const shot = await this.page.screenshot({ fullPage: true, animations: 'disabled', caret: 'hide' });
    if (process.env.PICTURES) writeFileSync(`${process.env.PICTURES}/${this.name.replace(/\W+/g, '-')}-${this.steps.length}.png`, shot);
    this.steps.push({ step: 'picture', parts: { picture: keep(createHash('sha256').update(shot).digest('hex')) } });
  }

  close = () => this.page.context().close();
}

const finished = (count: number = LEVELS.length) => ({ version: 1, records: [], best: Object.fromEntries(LEVELS.slice(0, count).map((l) => [l.id, { levelVersion: l.version, stars: 1, keys: 99 }])) });

async function playLevel(level: Level, n: number): Promise<void> {
  const random = rng(8400 + n);
  const main = LEVELS.includes(level);
  const p = await Player.open(browser, `level ${level.id}`, n % 4 === 3 ? 'zh-TW' : 'en', { [STORAGE_KEY]: finished() });
  const play = async () => {
    await p.goto(`levels/${level.id}${main ? '' : '?task=1'}`);
    // First a try with mistakes, given up; then one that rests, takes hints and finishes.
    const steps = level.recommended.keys.slice(0, 10).flatMap((k) => (random() < 0.6 ? [SLIPS[Math.floor(random() * SLIPS.length)]!, pressable(k)] : [pressable(k)]));
    for (const k of steps) await p.press(k, random() < 0.2 ? 1500 : 40);
    if (n % 5 === 0) await p.picture();
    await p.press('F2');
    if (n % 3 === 0) await p.note('rest', 45_000);
    if (n % 3 === 1) await p.click('hint-button');
    if (!(await p.focus())) await p.goto(`levels/${level.id}${main ? '' : '?task=1'}`);
    for (const k of level.recommended.keys) await p.press(pressable(k), 90);
    await p.note('finish', 700);
    // The result page loads its files the first time.
    await p.page.getByTestId('result').waitFor({ timeout: 5000 }).catch(() => undefined);
    await p.note('result', 3000);
    if (n % 5 === 0) await p.picture();
    // Once more, now with a best finish to race.
    if (n % 6 === 0 && level.kind === 'move') {
      await p.goto(`levels/${level.id}`);
      await p.click('ghost-toggle');
      await p.focus();
      for (const k of level.recommended.keys.slice(0, 5)) await p.press(pressable(k));
    }
  };
  await measured(p.page, play).finally(p.close);
}

/** Rounds of endless practice, with a slip or a detour now and then. */
async function rounds(p: Player, count: number, random: () => number, tick = 180): Promise<void> {
  for (let i = 0; i < count; i++) {
    const at = p.page.getByTestId('endless');
    if (!(await p.page.locator('.cm-content').count())) return;
    const best = parseKeys((await at.getAttribute('data-best'))!.replace(/ /g, ''));
    if (random() < 0.25) await p.press(SLIPS[Math.floor(random() * SLIPS.length)]!, tick);
    if (random() < 0.2) for (const k of ['l', 'h']) await p.press(k, tick);
    // A slip may have moved the cursor or the text: the shortest path then ends elsewhere, and F2 gives a new round.
    const id = await at.getAttribute('data-round');
    for (const k of best) await p.press(pressable(k), tick + Math.floor(random() * 200));
    if ((await at.getAttribute('data-round')) === id && (await p.page.locator('.cm-content').count())) {
      await p.press('Escape', tick);
      await p.press('F2', tick);
    }
  }
}

const ENDLESS: Record<string, (p: Player, random: () => number) => Promise<void>> = {
  'set of moves': async (p, random) => {
    await p.goto('endless');
    await rounds(p, 30, random);
    await p.picture();
    await p.note('rest', 1000);
    await p.click('endless-practice');
    await p.focus();
    await rounds(p, 4, random, 500);
    await p.click('endless-again');
    await rounds(p, 3, random);
    await p.click('endless-stop');
  },
  'set of edits': async (p, random) => {
    await p.goto('endless');
    await p.click('endless-track-edit');
    await p.focus();
    await rounds(p, 32, random, 700);
    await p.picture();
    await p.press('Enter', 1000);
    await p.press('Enter', 1000);
    await rounds(p, 3, random);
  },
  'sprint, pins and modes': async (p, random) => {
    await p.goto('endless');
    await p.click('endless-mode-sprint');
    await p.focus();
    await rounds(p, 12, random);
    await p.note('time is up', 60_000);
    await p.press('Enter', 100);
    await p.note('rest', 1000);
    await p.press('Enter', 100);
    await rounds(p, 2, random);
    await p.click('endless-mode-endless');
    for (const c of ['w', 'w', 'G']) await p.click(`pin-${c}`);
    await p.focus();
    await rounds(p, 3, random);
    await p.click('endless-track-edit');
    await p.click('endless-mode-daily');
    await p.click('endless-skip');
  },
  'daily set against a friend': async (p, random) => {
    await p.goto('endless/daily?date=2026-12-24&vs=40');
    await rounds(p, 45, random);
    await p.note('end', 1000);
    await p.picture();
    await p.click('endless-again');
    await rounds(p, 3, random);
  },
  'chapter drill': async (p, random) => {
    await p.goto('endless/chapter/9');
    await rounds(p, 5, random);
    await p.click('endless-drill-stop');
    await p.focus();
    await rounds(p, 2, random);
  },
  'free practice': async (p, random) => {
    await p.goto('practice/1');
    for (let i = 0; i < 40; i++) await p.press(SLIPS[Math.floor(random() * SLIPS.length)]!);
    await p.press('Escape');
    await p.click('another-text');
  },
};

/** The pages without an editor, for a new player, one on the way and one who finished. */
const PAGES = ['', 'chapters', 'real-vim', 'profile', 'profile/records', 'profile/settings', 'windows', 'before-dark', 'levels/nothing'];
async function pages(name: string, locale: string, done: number | null): Promise<void> {
  const p = await Player.open(browser, `pages, ${name}, ${locale}`, locale, done === null ? {} : { [STORAGE_KEY]: finished(done) });
  await measured(p.page, async () => {
    for (const path of PAGES) {
      await p.goto(path, 'main h1, main h2');
      await p.note('rest', 5000);
      await p.picture();
    }
  }).finally(p.close);
}

let broken = 0;
async function screens(): Promise<void> {
  const only = new RegExp(process.env.ONLY ?? '');
  const jobs: (() => Promise<void>)[] = [...LEVELS, ...TASKS].flatMap((l, i) => (only.test(`level ${l.id}`) ? [() => playLevel(l, i)] : []));
  for (const locale of ['en', 'zh-TW']) for (const [name, done] of [['new', null], ['level 20', 20], ['level 90', 90], ['finished', LEVELS.length]] as const) if (only.test(`pages, ${name}, ${locale}`)) jobs.push(() => pages(name, locale, done));
  let n = 0;
  for (const locale of ['en', 'zh-TW'])
    for (const [open, editOpen] of [[3, undefined], [LADDER.length, EDIT_LADDER.length]])
      for (const [name, play] of Object.entries(ENDLESS)) {
        const seed = 900 + n++;
        if (!only.test(name)) continue;
        // Long ones first, so that no window is left with one at the end.
        jobs.unshift(async () => {
          const p = await Player.open(browser, `${name}, ${locale}, ${open} moves open`, locale, { [STORAGE_KEY]: finished(), [ENDLESS_KEY]: { ...emptyEndless(), open, ...(editOpen ? { editOpen } : {}) } });
          await measured(p.page, () => play(p, rng(seed))).finally(p.close);
        });
      }
  // PART=8 plays every eighth run, for a quick look; ONLY='indent|daily' the ones with that in their name.
  const part = Number(process.env.PART ?? 1);
  jobs.splice(0, jobs.length, ...jobs.filter((_, i) => i % part === 0));
  await Promise.all(
    Array.from({ length: Number(process.env.WINDOWS ?? 4) }, async () => {
      for (let job = jobs.shift(); job; job = jobs.shift()) {
        // A run that breaks off says so, and the others go on.
        await job().catch((e: unknown) => {
          broken++;
          console.log(`broken off: ${e instanceof Error ? e.message.split('\n')[0] : e} ${e instanceof Error ? (/same-check\.ts:\d+/.exec(e.stack?.split('\n').filter((l) => !l.includes('Player')).join('\n') ?? '')?.[0] ?? '') : ''}`);
        });
      }
    }),
  );
}

const began = Date.now();
if (what !== 'screens') await editor();
if (what !== 'editor') await screens();
await browser.close();
await server.close();
writeFileSync(out, JSON.stringify(result));
const runs = Object.values(result.runs);
console.log(`${runs.length} runs, ${runs.reduce((n, r) => n + r.length, 0)} steps in ${Math.round((Date.now() - began) / 1000)} s`);
// How much of each file these runs went through: what never ran is not checked.
for (const [file, hit] of [...covered].sort(([a], [b]) => a.localeCompare(b))) {
  const code = sources.get(file)!.split('\n//# sourceMappingURL')[0]!;
  const ran = hit.subarray(0, code.length).reduce((n, v) => n + v, 0);
  if (code.length > 8000) console.log(`${String(Math.round((100 * ran) / code.length)).padStart(3)}% ${file}`);
}
process.exit(broken ? 1 : 0);
