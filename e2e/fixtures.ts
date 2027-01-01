import { test as base, expect, type BrowserContext, type CDPSession, type Locator, type Page } from '@playwright/test';
import { LEVELS } from '../src/levels';
import { textEquals } from '../src/core/goals';
import type { Frame } from '../src/core/motions';
import { STORAGE_KEY } from '../src/core/storage';
import type { Key, Level } from '../src/core/types';
import { UNCAUGHT } from './uncaught';

/** Where playwright.config.ts serves the game. */
export const BASE_URL = `http://localhost:${process.env.E2E_PORT ?? 5199}`;

/**
 * E2E_SLOW=6 runs every test on a processor that much slower: a test that only fails there would fail now and
 * then on a busy CI machine too. Use it with --timeout 240000 (docs/stages/68.md).
 */
const SLOW = Number(process.env.E2E_SLOW ?? 1);

/**
 * Firefox logs a typeface that was still loading when the page was left (NS_BINDING_ABORTED). Nothing is missing on the
 * page that comes next; a file that is really gone has another status.
 */
export const CUT_OFF_FONT = /downloadable font: download failed.*status=2152398850/;

/** Fails the test on any console error or uncaught page error. */
export const test = base.extend<{ errors: string[] }>({
  errors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      if (SLOW > 1) {
        const cdp = await page.context().newCDPSession(page);
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: SLOW });
      }
      page.on('console', (m) => {
        // Playwright's own Firefox code logs a page load that the next one cuts off. That is not the game's.
        if (m.location().url.startsWith('chrome://juggler/')) return;
        if (m.type() === 'error' && !CUT_OFF_FONT.test(m.text())) errors.push(`${m.text()} ${m.location().url}`.trim());
      });
      page.on('pageerror', (e) => errors.push(UNCAUGHT + String(e)));
      // Every level asks for its fewest-keys board, signed in or not. Without a test server, nobody is on it yet.
      // Tests with a server (cloud.spec) route the API after this, so theirs wins.
      await page.route(/^http:\/\/api\.test\/leaderboard\//, (route) =>
        route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ level: '', version: 1, rows: [], me: null }) }),
      );
      await use(errors);
      expect(errors, 'console errors').toEqual([]);
    },
    { auto: true },
  ],
});
export { expect };

/** Chromium's debugging session, for keys and slowness Playwright cannot make. The test is skipped elsewhere. */
export async function devtools(page: Page): Promise<CDPSession> {
  test.skip(page.context().browser()?.browserType().name() !== 'chromium', 'needs the Chromium debugging session');
  return page.context().newCDPSession(page);
}

/** Let the page use the clipboard. Firefox has no such permission: a setting in playwright.config.ts allows it. */
export async function allowClipboard(context: BrowserContext): Promise<void> {
  if (context.browser()?.browserType().name() === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write']);
}

const PLAYWRIGHT_KEY: Record<string, string> = { '<Esc>': 'Escape', '<CR>': 'Enter', '<Space>': 'Space', '<BS>': 'Backspace' };

export async function pressKeys(page: Page, keys: readonly string[]): Promise<void> {
  for (const k of keys) await page.keyboard.press(PLAYWRIGHT_KEY[k] ?? k.replace(/^<C-(.)>$/, 'Control+$1'));
}

/** A save in which the first `count` levels are finished. */
export function saveWith(count: number): string {
  const best: Record<string, unknown> = {};
  for (const l of LEVELS.slice(0, count)) best[l.id] = { levelVersion: l.version, stars: 1, keys: 99 };
  return JSON.stringify({ version: 1, records: [], best });
}

/** Pretend the first `count` levels are finished so later levels are unlocked. */
export async function unlockLevels(page: Page, count: number): Promise<void> {
  await page.addInitScript(
    ([key, value]) => {
      if (!sessionStorage.getItem('seeded')) {
        localStorage.setItem(key!, value!);
        sessionStorage.setItem('seeded', '1');
      }
    },
    [STORAGE_KEY, saveWith(count)],
  );
}

/** Open an unlocked level by its address. Where the way there matters, a test starts at home and uses `clickLevel`. */
export async function openLevel(page: Page, id: string): Promise<void> {
  await page.goto(`/levels/${id}`);
  await expect(page.locator('.cm-content')).toBeFocused();
}

export async function readSave(page: Page): Promise<any> {
  return page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? 'null'), STORAGE_KEY);
}

/** Wait until one-off animations (stars, banners) are done, so checks see the final look. Endless ones (the monk breathing) are ignored. */
export async function settle(page: Page): Promise<void> {
  await page.waitForFunction(() =>
    document.getAnimations().every((a) => a.effect?.getTiming().iterations === Infinity || a.playState !== 'running'),
  );
}

/** How far a color stands out from what is behind the element, as WCAG counts it (1 to 21). */
export async function contrastOf(target: Locator, property: 'color' | 'backgroundColor' | 'borderLeftColor'): Promise<number> {
  return target.first().evaluate((el, prop) => {
    const rgb = (color: string) => color.match(/[\d.]+/g)!.map(Number);
    const light = (color: string) => {
      const [r, g, b] = rgb(color).map((n) => (n / 255 <= 0.04045 ? n / 255 / 12.92 : ((n / 255 + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    let behind = prop === 'color' ? el : el.parentElement!;
    while (behind.parentElement && rgb(getComputedStyle(behind).backgroundColor)[3] === 0) behind = behind.parentElement;
    const [a, b] = [light(getComputedStyle(el)[prop]), light(getComputedStyle(behind).backgroundColor)];
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  }, property);
}

/** Click a level button, unfolding its chapter (and the finished-chapters group) on the home screen first. */
export async function clickLevel(page: Page, testId: string): Promise<void> {
  const button = page.getByTestId(testId);
  await button.waitFor({ state: 'attached' });
  await button.evaluate((el) => {
    for (let d = el.closest('details'); d; d = d.parentElement?.closest('details') ?? null) d.open = true;
  });
  await button.click();
}

/**
 * For tests that play many levels one after another: the 0.6 s between the last key and the result screen is for
 * the eye. The tests of that pause itself (play-flow.spec) keep it.
 */
export async function skipFinishPause(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const later = window.setTimeout.bind(window);
    (window as { setTimeout: unknown }).setTimeout = (f: () => void, ms?: number, ...rest: unknown[]) => later(f, ms === 600 ? 30 : ms, ...rest);
  });
}

/**
 * Type a whole path live. Every key is allowed (no hint says otherwise, at any moment) and counted, and the level
 * ends on the last key, not before.
 */
export async function typePath(page: Page, keys: readonly string[]): Promise<void> {
  await page.evaluate(() => {
    const w = window as unknown as { hintsSeen?: Set<string>; hintWatch?: MutationObserver };
    const seen = (w.hintsSeen = new Set());
    w.hintWatch?.disconnect();
    w.hintWatch = new MutationObserver(() => seen.add(document.querySelector('[data-testid=hint]')?.textContent ?? ''));
    w.hintWatch.observe(document.body, { subtree: true, childList: true, characterData: true });
  });
  await pressKeys(page, keys.slice(0, -1));
  await expect(page.getByTestId('key-count')).toHaveText(String(keys.length - 1));
  await expect(page.getByTestId('result')).toHaveCount(0);
  await pressKeys(page, keys.slice(-1));
  await expect(page.getByTestId('result')).toBeVisible();
  const hints = await page.evaluate(() => [...(window as unknown as { hintsSeen: Set<string> }).hintsSeen]);
  expect(hints.filter((h) => /not used|does not/.test(h)), 'every key is allowed').toEqual([]);
}

/** The paths of a level that have to work: the recommended one, and the shortest or best known one if it is another. */
export function pathsOf(level: Level): { name: string; keys: Key[] }[] {
  const paths = [{ name: 'recommended', keys: level.recommended.keys }];
  if (level.best.keys.join('') !== level.recommended.keys.join('')) paths.push({ name: level.best.proven ? 'shortest' : 'best known', keys: level.best.keys });
  if (level.alike) paths.push({ name: 'just as good', keys: level.alike });
  return paths;
}

/** What the editor needs to know of a level, for the harness page. */
export function setupOf(level: Level) {
  return {
    text: level.text,
    start: level.start,
    editable: level.kind === 'edit',
    ...(level.kind === 'edit' && level.undoFrom ? { undoFrom: level.undoFrom } : {}),
    ...(level.kind === 'edit' && level.history ? { history: level.history } : {}),
    ...(level.kind === 'edit' && level.before ? { before: level.before } : {}),
    ...(level.kind === 'edit' && level.clipboard !== undefined ? { clipboard: level.clipboard } : {}),
  };
}

/** Opens the page that has only the game's editor, where a path runs in a moment. */
export async function openHarness(page: Page): Promise<void> {
  await page.goto('/harness.html');
  await expect(page).toHaveTitle('harness ready');
}

/** Runs the keys in the game's editor: null when they finish the level with the last key, or what is wrong. */
export async function problemWith(page: Page, level: Level, keys: readonly Key[]): Promise<string | null> {
  const frames = await page.evaluate(([setup, k]) => (window as unknown as { record: (s: unknown, k: unknown) => Frame[] }).record(setup, k), [setupOf(level), keys] as const);
  if (frames.length !== keys.length + 1) return `${frames.length - 1} of ${keys.length} keys`;
  const last = frames.at(-1)!;
  if (level.kind === 'edit') {
    if (!textEquals(last.text, level.target)) return `ends as ${JSON.stringify(last.text)}`;
    if (level.requireWq ? !last.wq : last.mode !== 'normal') return `ends in ${last.mode} mode`;
    return null;
  }
  let done = 0;
  for (const [i, f] of frames.entries()) {
    const goal = level.goals[done];
    if (goal && f.cursor.line === goal.line && f.cursor.ch === goal.ch) done++;
    if (done === level.goals.length && i < keys.length) return `is there after ${i} keys`;
  }
  return done === level.goals.length ? null : `reaches ${done} of ${level.goals.length} targets`;
}
