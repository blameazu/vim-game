import type { Page } from '@playwright/test';
import { clickLevel, expect, pressKeys, test, unlockLevels } from './fixtures';
import { LEVELS, TASKS } from '../src/levels';
import { parseKeys } from '../src/core/keys';
import { rng } from '../src/levels/kata';
import type { Key, Level } from '../src/core/types';

// Random keys in a level, compared with a clean editor that gets the same keys.
// The normal run takes a few levels. All of them: FUZZ_LEVELS=all FUZZ_ROUNDS=6 FUZZ_SEED=2 (docs/stages/96.md).

const ROUNDS = Number(process.env.FUZZ_ROUNDS ?? 3);
const SEED = Number(process.env.FUZZ_SEED ?? 1);
const NORMAL = ['search', 'macro-count', 'again-at-colon', 'cgn-dot'];
const all: readonly Level[] = [...LEVELS, ...TASKS];
const wanted = process.env.FUZZ_LEVELS?.split(',') ?? NORMAL;
const chosen = [...all.entries()].filter(([, l]) => wanted[0] === 'all' || wanted.includes(l.id));

/** Part of the solution, then commands of the level in any order, some of them left halfway. */
function randomKeys(level: Level, random: () => number): Key[] {
  const pick = <T,>(xs: readonly T[]) => xs[Math.floor(random() * xs.length)]!;
  const text = level.text.join('\n');
  const char = () => pick([...text].filter((c) => /[!-~]/.test(c)));
  const word = () => pick(text.match(/\w+/g) ?? ['a']);
  const names = level.allowed.filter((a) => a !== 'count' && a !== ':wq');
  const motions = names.filter((a) => /^([hjklwbeWBE0^$GnN{}%;,]|gg|gn|i.|a.)$/.test(a));
  const path = level.recommended.keys;
  const out: Key[] = random() < 0.7 ? path.slice(0, Math.floor(random() * path.length)) : [];
  const n = Math.floor(random() * 7);
  for (let i = 0; i < n; i++) {
    const a = pick([...names, '<Esc>', '<Esc>']);
    if (level.allowed.includes('count') && random() < 0.15) out.push(String(2 + Math.floor(random() * 3)));
    if (a.startsWith(':')) out.push(':', ...`${a.slice(1).replace("'<,'>", '')}/${word()}/x/`, ...(random() < 0.7 ? ['<CR>'] : []));
    else if (a === '/' || a === '?') out.push(a, ...word().slice(0, 4), ...(random() < 0.8 ? ['<CR>'] : []));
    else if (/^[fFtTr]$/.test(a)) out.push(a, char());
    else if (/^[qm'`@]$/.test(a)) out.push(a, 'a');
    else if (/^([dcy<>=]|g[uU~])$/.test(a) && motions.length) out.push(...parseKeys(a), ...(random() < 0.85 ? parseKeys(pick(motions)) : []));
    else out.push(...parseKeys(a));
    // Text to type, when that began Insert mode.
    if (/^([iaAIoOsSCc]|cc)$/.test(a) || out.at(-2) === 'c') out.push(...word().slice(0, 3), ...(random() < 0.7 ? (['<Esc>'] as Key[]) : []));
  }
  return out;
}

interface State {
  text: string;
  line: number;
  ch: number;
  mode: string;
}

const live = (page: Page): Promise<State> =>
  page.evaluate(() => {
    const { state } = (window as any).__gameView;
    const { head } = state.selection.main;
    const line = state.doc.lineAt(head);
    return { text: state.doc.toString(), line: line.number - 1, ch: head - line.from, mode: document.querySelector<HTMLElement>('.game')?.dataset.mode ?? '' };
  });

/** What a clean editor, on another page, does with the same keys. */
const clean = (page: Page, id: string, keys: readonly Key[]): Promise<State> =>
  page.evaluate(
    async ([id, keys]) => {
      const { record, setups } = window as any;
      const frame = record(setups[id], keys).at(-1);
      return { text: frame.text.join('\n'), line: frame.cursor.line, ch: frame.cursor.ch, mode: frame.mode };
    },
    [id, keys] as const,
  );

/** A drawn selection ends one letter further than Vim's cursor, so there only the line counts. */
const place = (s: State, mode: string) => `${s.text}\n@${s.line}${/visual|prompt|confirm/.test(mode) ? '' : `:${s.ch}`}`;
const taken = (page: Page) => page.getByTestId('key-log').locator('li').allTextContents();
const done = (page: Page) => page.getByTestId('result').isVisible();

async function fresh(page: Page) {
  await expect(page.locator('.cm-content')).toBeFocused();
  await expect(page.getByTestId('key-count')).toHaveText('0');
}

async function start(page: Page, oracle: Page, level: Level) {
  await oracle.goto('/harness.html');
  await expect(oracle).toHaveTitle('harness ready');
  await oracle.evaluate((setups) => void ((window as any).setups = setups), Object.fromEntries(all.map((l) => [l.id, setup(l)])));
  await unlockLevels(page, LEVELS.length);
  await page.goto('/');
  await clickLevel(page, `level-${level.id}`);
  await fresh(page);
}

/** setupOf in src/editor/engine.ts, which needs a browser. */
const setup = (level: Level) => ({
  text: level.text,
  start: level.start,
  editable: level.kind === 'edit',
  ...(level.kind === 'edit' ? { undoFrom: level.undoFrom, history: level.history, clipboard: level.clipboard } : {}),
});

/** Keys that show what an earlier editor left behind, if it did. */
const PROBES = ['n', 'N', 'p', 'P', '.', ';', ',', '@a', '@@', '@:', "'a", '`a', 'gv', '"ap', '"+p', '"0p', '<C-o>', '<C-i>', 'u', '<C-r>', 'cgn', 'gn', 'j', '$j'].map(parseKeys);

for (const [i, level] of chosen) {
  test(`nothing of an earlier try is left in the editor: ${level.id}`, async ({ page, context }) => {
    test.setTimeout(150_000);
    const random = rng(SEED * 7000 + i);
    const pick = <T,>(xs: readonly T[]) => xs[Math.floor(random() * xs.length)]!;
    const oracle = await context.newPage();
    await start(page, oracle, level);
    let now = level;
    const home = async () => {
      await page.evaluate(() => {
        history.pushState({}, '', '/');
        dispatchEvent(new PopStateEvent('popstate'));
      });
      await expect(page.locator('.cm-content')).toHaveCount(0);
    };
    for (let r = 0; r < ROUNDS; r++) {
      const before = randomKeys(now, random);
      await pressKeys(page, before);
      await page.waitForTimeout(20);
      const how = (await done(page)) ? 'again' : pick(['F2', 'F2 twice', 'demo', 'hints', 'finish', 'away and back', 'another level', 'look at another']);
      if (how === 'again' || how === 'finish') {
        if (how === 'finish') {
          await page.keyboard.press('F2');
          await fresh(page);
          await pressKeys(page, now.recommended.keys);
        }
        await page.getByTestId('retry').waitFor();
        // The result screen plays both solutions in hidden editors.
        await page.waitForTimeout(random() * 500);
        await page.getByTestId('retry').click();
      } else if (how === 'away and back') {
        await home();
        await page.goBack();
      } else if (how === 'another level' || how === 'look at another') {
        await home();
        const other = LEVELS[Math.min(LEVELS.length - 1, Math.max(0, i + pick([-2, -1, 1, 2])))]!;
        await clickLevel(page, `level-${other.id}`);
        if (how === 'another level') now = other;
        else {
          await fresh(page);
          await pressKeys(page, randomKeys(other, random));
          if (await done(page)) await page.getByTestId('retry').click();
          await home();
          await clickLevel(page, `level-${now.id}`);
        }
      } else {
        if (how === 'demo' && (await page.getByTestId('demo-button').isVisible())) await page.getByTestId('demo-button').click();
        if (how === 'hints') for (let n = 0; n < 3; n++) await page.keyboard.press('F4');
        await page.keyboard.press('F2');
        if (how === 'F2 twice') {
          await pressKeys(page, now.recommended.keys.slice(0, 2));
          await page.keyboard.press('F2');
        }
      }
      await fresh(page);
      for (let k = 0; k < 4; k++) await pressKeys(page, pick(PROBES));
      await page.waitForTimeout(20);
      if (await done(page)) {
        await page.getByTestId('retry').click();
        await fresh(page);
        continue;
      }
      const is = await live(page);
      const keys = await taken(page);
      expect(place(is, is.mode), `${now.id}, ${before.join('')}, then ${how}, then ${keys.join('')}`).toBe(place(await clean(oracle, now.id, keys), is.mode));
    }
  });

  test(`the last hint finishes the level from anywhere: ${level.id}`, async ({ page, context }) => {
    test.setTimeout(150_000);
    const random = rng(SEED * 1000 + i);
    const oracle = await context.newPage();
    await start(page, oracle, level);
    const result = page.getByTestId('result');
    for (let r = 0; r < ROUNDS; r++) {
      await pressKeys(page, randomKeys(level, random));
      await page.waitForTimeout(30);
      const is = await live(page);
      const keys = await taken(page);
      for (let n = 0; n < 3; n++) await page.keyboard.press('F4');
      const way = page.getByTestId('way-on');
      // A level that the keys finished opens its result a moment later, and gives no more hints.
      await expect(way.or(result).first(), keys.join('')).toBeVisible({ timeout: 10_000 });
      if (await way.isVisible()) {
        expect(place(is, is.mode), keys.join('')).toBe(place(await clean(oracle, level.id, keys), is.mode));
        expect(await live(page), `asking after ${keys.join('')}`).toEqual(is);
        if ((await way.textContent())!.startsWith('Press F2')) {
          await page.keyboard.press('F2');
          await fresh(page);
        }
        const more = await page.getByTestId('way-on-keys').locator('li').allTextContents();
        await pressKeys(page, more);
        await expect(result, `${keys.join('')} then ${more.join('')}`).toBeVisible();
      }
      await page.getByTestId('retry').click();
      await fresh(page);
    }
  });
}
