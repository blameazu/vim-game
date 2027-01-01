import type { Browser, CDPSession } from '@playwright/test';
import { LEVELS, TASKS } from '../src/levels';
import { STORAGE_KEY } from '../src/core/storage';
import { SETTINGS_KEY } from '../src/core/settings';
import { MemoryStore } from '../server/src/store';
import { BASE_URL, CUT_OFF_FONT, pressKeys } from './fixtures';
import { account, serve } from './server';

/**
 * An impatient person on every screen (stage 85): random keys, clicks, back and forward, another language or
 * look, another window size, leaving in the middle of a round. After every step the page must still show
 * something sensible without errors, and now and then a level must still be playable to its end. The same seed
 * makes the same choices, though not the same timing. How to run it for longer: docs/stages/85.md.
 */

export interface SiteFuzzOptions {
  seed: number;
  steps: number;
  log?: (line: string) => void;
}

const SIZES = [
  [1280, 800],
  [1920, 1080],
  [1024, 600],
  [800, 400],
  [390, 844],
  [320, 568],
] as const;
/** What fingers land on: commands, text, and the keys around them. */
const KEYS = [...'hjklwbeWBEggG0$^fFtTxXdDcCyYpPuiaoOIArRsSvVnN*#/?:;,.%~<>{}()[]"\'`@qm123 45zZ&=+-_|', 'Escape', 'Escape', 'Escape', 'Enter', 'Enter', 'Backspace', 'Tab', 'Shift+Tab', 'ArrowDown', 'ArrowLeft', 'Delete', 'Home', 'PageDown', 'F2', 'F2', 'F4', 'F6', 'Control+d', 'Control+u', 'Control+v', 'Control+r', 'Control+o', 'Control+i', 'Control+a', 'Control+c', 'Control+z', 'Control+w', 'Alt+x', 'CapsLock'];
const PLAYABLE = [...LEVELS, ...TASKS];

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export async function fuzzSite(browser: Browser, { seed, steps, log = () => undefined }: SiteFuzzOptions): Promise<void> {
  const random = rng(seed * 7919);
  const int = (n: number) => Math.floor(random() * n);
  const pick = <T>(list: readonly T[]): T => list[int(list.length)]!;
  const story: string[] = [];
  const say = (line: string) => {
    story.push(line);
    log(line);
  };
  const problems: string[] = [];
  const fail = (what: string) => {
    if (!problems.includes(what)) problems.push(what);
  };
  // Half of the runs never load the page again, so what a tab collects over time can be seen.
  const stays = seed % 2 === 0;
  const finished = pick([0, 1, 4, 20, 60, LEVELS.length]);
  const language = pick(['en', 'zh-TW']);
  // Some have a touch screen, some an account.
  const touch = seed % 5 === 0;
  const signsUp = seed % 3 === 0;

  const context = await browser.newContext({ baseURL: BASE_URL, serviceWorkers: 'block', viewport: { width: 1280, height: 800 }, ...(touch ? { hasTouch: true, isMobile: true } : {}) });
  context.setDefaultTimeout(10_000);
  // Nothing outside is opened, only asked for.
  await context.route((url) => url.origin !== BASE_URL, (route) => route.abort());
  await serve(context, new MemoryStore());
  await context.addInitScript(
    ([save, saveText, settings, settingsText]) => {
      if (localStorage.getItem('fuzz')) return;
      localStorage.setItem('fuzz', '1');
      localStorage.setItem(save!, saveText!);
      localStorage.setItem(settings!, settingsText!);
    },
    [
      STORAGE_KEY,
      JSON.stringify({ version: 1, records: [], best: Object.fromEntries(LEVELS.slice(0, finished).map((l) => [l.id, { levelVersion: l.version, stars: 2, keys: l.recommended.keys.length + 1 }])) }),
      SETTINGS_KEY,
      JSON.stringify({ version: 1, language }),
    ],
  );
  const page = await context.newPage();
  context.on('page', (p) => {
    if (p !== page) void p.close().catch(() => undefined);
  });
  page.on('console', (m) => {
    // Refused passwords and links that lead outside are part of the game.
    if (m.type() === 'error' && !/Failed to load resource/.test(m.text()) && !CUT_OFF_FONT.test(m.text())) fail(`console: ${m.text().slice(0, 400)}`);
  });
  page.on('pageerror', (e) => fail(`the page threw ${e.stack ?? e}`.slice(0, 600)));
  page.on('dialog', (d) => void d.accept().catch(() => undefined));

  /** Run in the page; again when it was just being replaced. */
  async function ask<T, A>(fn: (a: A) => T, arg: A): Promise<Awaited<T>> {
    for (let i = 0; ; i++)
      try {
        return await page.evaluate(fn as never, arg as never);
      } catch (e) {
        if (i >= 20 || !/context was destroyed|navigat/i.test(String(e))) throw e;
        await page.waitForTimeout(100);
      }
  }
  const where = () => ask(() => location.pathname + location.search, null);
  const spa = (to: string) =>
    ask((p) => {
      history.pushState(null, '', p);
      dispatchEvent(new PopStateEvent('popstate'));
    }, to);

  // A broken % code only where the page is never loaded again: the web server would answer it, not the game.
  function address(): string {
    const l = pick(LEVELS.slice(0, Math.max(1, Math.min(LEVELS.length, finished + 1))));
    return pick(['/', '/', '/profile', '/profile/records', '/profile/settings', '/leaderboard', `/leaderboard/${l.id}`, '/chapters', '/real-vim', '/windows', '/before-dark', '/before-dark', '/endless', '/endless', '/endless/daily', '/endless/daily?date=2026-12-24&vs=300', '/endless/daily?date=2026-12-24&vs=300&s=2', `/endless/chapter/${int(32)}`, `/practice/${int(5)}`, `/levels/${l.id}`, `/levels/${l.id}`, `/levels/${l.id}`, `/levels/${l.id}?review=w`, `/levels/${pick(TASKS).id}?task=1`, `/levels/${l.id}/result`, '/shortest/2026-12-24', '/nothing/here', ...(stays ? ['/levels/%E0%A4%A'] : [])]);
  }

  /** Click something that can be clicked and is on screen, the way a mouse does. */
  async function clickSomething(): Promise<string> {
    const target = await ask((r) => {
      const all = [...document.querySelectorAll<HTMLElement>('button, a[href], summary, input, textarea, select, [role=button], .cm-content')].filter((el) => {
        if ((el as HTMLButtonElement).disabled) return false;
        const b = el.getBoundingClientRect();
        return b.width > 0 && b.height > 0 && getComputedStyle(el).visibility !== 'hidden';
      });
      const el = all[Math.floor(r * all.length)];
      if (!el) return null;
      el.scrollIntoView({ block: 'center' });
      const b = el.getBoundingClientRect();
      return { x: b.x + b.width / 2, y: b.y + b.height / 2, name: `${el.tagName.toLowerCase()} ${el.dataset.testid ?? (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 40)}`, field: el.matches('input:not([type=checkbox]):not([type=radio]), textarea') };
    }, random());
    if (!target) return 'nothing to click';
    if (touch) await page.touchscreen.tap(target.x, target.y);
    else await page.mouse.click(target.x, target.y, { clickCount: random() < 0.15 ? 2 : 1 });
    if (target.field) await page.keyboard.type(pick(['ada', 'correct horse', '中文', ' ', "<b>'x", 'x'.repeat(80)]));
    return target.name;
  }

  async function mash(n: number): Promise<string> {
    const keys = Array.from({ length: n }, () => pick(KEYS));
    // Not Playwright's own waiting between keys: several arrive before the page has drawn once.
    await Promise.all(keys.map((k) => page.keyboard.press(k === ' ' ? 'Space' : k)));
    return keys.join(' ');
  }

  /** False when the page was on its way to another one: the click before had just opened it. */
  async function reach(kind: string, act: () => Promise<unknown>): Promise<boolean> {
    try {
      await act();
      return true;
    } catch (e) {
      if (await page.getByTestId(kind).isVisible()) throw e;
      return false;
    }
  }

  /** The keys must still work: start again and finish. */
  async function finishIt(): Promise<string | null> {
    const at = await ask(() => {
      const el = document.querySelector<HTMLElement>('[data-testid=game], [data-testid=endless]');
      return el && { kind: el.dataset.testid!, level: el.dataset.level ?? '' };
    }, null);
    if (!at) return null;
    if (at.kind === 'game') {
      const level = PLAYABLE.find((l) => l.id === at.level);
      if (!level) return null;
      const editor = page.locator('.cm-content');
      if (await page.getByTestId('result').isVisible()) return null;
      if (!(await reach(at.kind, () => editor.click({ timeout: 5000 })))) return null;
      await page.keyboard.press('F2');
      await page.waitForFunction(() => document.querySelector('[data-testid=key-count]')?.textContent === '0' && !!document.querySelector('.cm-content:focus'), null, { timeout: 5000 }).catch(() => null)
        .then(async (ok) => ok ?? ((await page.locator(`[data-level="${at.level}"]`).isVisible()) ? fail(`${at.level}: F2 does not start again`) : null));
      if (problems.length || !(await page.getByTestId('game').isVisible())) return null;
      await pressKeys(page, level.recommended.keys);
      await page
        .getByTestId('result')
        .waitFor({ timeout: 5000 })
        .catch(async () => fail(`${at.level}: the recommended keys do not finish it: ${await page.getByTestId('hint').textContent({ timeout: 500 }).catch(() => '')}`));
      return at.level;
    }
    const again = page.getByTestId('endless-again');
    if (await again.isVisible()) await again.click({ timeout: 5000 });
    if (!(await reach(at.kind, () => page.locator('.cm-content').click({ timeout: 5000 })))) return null;
    await page.keyboard.press('F2');
    await page.locator('.cm-content:focus').waitFor({ timeout: 5000 }).catch(() => fail('endless: the editor does not get the keys'));
    const main = page.getByTestId('endless');
    await page.waitForTimeout(50);
    // The click before may have been leaving this page.
    if (!(await main.isVisible())) return null;
    const id = await main.getAttribute('data-round');
    await pressKeys(page, (await main.getAttribute('data-best'))!.split(' '));
    await page
      .waitForFunction((x) => {
        const el = document.querySelector<HTMLElement>('[data-testid=endless]');
        return !el || el.dataset.round !== x || !!document.querySelector('[data-testid=endless-again]');
      }, id, { timeout: 5000 })
      .catch(() => fail('endless: the shortest keys do not finish the round'));
    return 'a round of endless practice';
  }

  async function oneStep(step: number) {
    const n = random() * 100;
    const at = `${step} ${await where()}:`;
    if (n < 26) say(`${at} keys ${await mash(1 + int(14))}`);
    else if (n < 56) say(`${at} click ${await clickSomething()}`);
    else if (n < 64) {
      const done = await finishIt();
      say(`${at} ${done ? `finishes ${done}` : 'nothing to finish'}`);
    } else if (n < 72) {
      const times = 1 + int(3);
      const way = pick(['back', 'back', 'forward'] as const);
      say(`${at} ${way} ${times}`);
      // The first page of the tab stays: leaving the site altogether is not a fault.
      await ask(([w, t]) => {
        const nav = (window as unknown as { navigation: { currentEntry: { index: number } } }).navigation;
        const n = w === 'back' ? Math.min(t as number, nav.currentEntry.index) : (t as number);
        for (let i = 0; i < n; i++) history[w as 'back' | 'forward']();
      }, [way, times] as [string, number]);
      await page.waitForTimeout(60);
    } else if (n < 82) {
      const to = address();
      if (stays || random() < 0.5) {
        say(`${at} moves to ${to}`);
        await spa(to);
      } else {
        say(`${at} opens ${to}`);
        await page.goto(to).catch(() => undefined);
      }
    } else if (n < 86) {
      const [width, height] = pick(SIZES);
      say(`${at} window ${width}x${height}`);
      await ask(() => document.fullscreenElement && document.exitFullscreen(), null);
      await page.setViewportSize({ width, height });
    } else if (n < 90) {
      await spa('/profile/settings');
      const button = pick(['language-en', 'language-zh-TW', 'text-size-s', 'text-size-l', 'terminal-mode', 'sound-off', 'sound-all'].filter((b) => !stays || !b.startsWith('language')));
      say(`${at} setting ${button}`);
      await page.getByTestId(button).click();
      if (random() < 0.7) await ask(() => history.back(), null);
    } else if (n < 93 && !stays) {
      say(`${at} reload`);
      await page.reload();
    } else if (n < 96) {
      const key = pick(['j', 'x', 'w', 'Enter', 'Escape', 'F2', 'u']);
      say(`${at} holds ${key}`);
      for (let i = 0; i < 25; i++) await page.keyboard.down(key);
      await page.keyboard.up(key);
    } else {
      const [x, y] = [int(320), int(400)];
      say(`${at} drags from ${x},${y}`);
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + 150, y + 90, { steps: 4 });
      await page.mouse.up();
      await page.mouse.wheel(0, int(1500) - 500);
    }
  }

  /** What a person would call broken, looking at the page. */
  async function look(when: string) {
    let bad: string | null = null;
    for (let i = 0; i < 40; i++) {
      const t0 = Date.now();
      bad = await ask(async () => {
        await new Promise((r) => requestAnimationFrame(r));
        const main = document.querySelector('main');
        if (document.querySelector('[data-testid=error]')) return 'shows the error page';
        const text = main?.innerText.trim() ?? '';
        if (text.length < 15) return `is blank (${text})`;
        const odd = /undefined|\bNaN\b|\[object |\bInfinity\b/.exec(document.body.innerText);
        if (odd) return `says ${odd[0]}: ${document.body.innerText.slice(Math.max(0, odd.index - 60), odd.index + 40)}`;
        const wide = document.documentElement.scrollWidth - innerWidth;
        if (wide > 1) {
          const out = [...document.querySelectorAll('body *')].filter((e) => e.getBoundingClientRect().right > innerWidth + 1).slice(0, 5);
          return `is ${wide}px wider than the window of ${innerWidth}px: ${out.map((e) => `${e.tagName.toLowerCase()}.${e.className}`).join(', ')}`;
        }
        if (!document.title) return 'has no title';
        return null;
      }, null);
      if (Date.now() - t0 > 4000) fail(`${when}: the page did not answer for ${Date.now() - t0} ms`);
      if (!bad) return;
      await page.waitForTimeout(125);
    }
    fail(`${when}: ${await where()} ${bad}`);
  }

  // What a tab holds after a cleaning, seen from a page that is always the same. The page before it may still be there.
  let cdp: CDPSession | null = null;
  async function weigh() {
    cdp ??= await context.newCDPSession(page);
    await spa('/');
    await page.waitForTimeout(300);
    await spa('/real-vim');
    await page.locator('main').first().waitFor();
    await page.waitForTimeout(700);
    await cdp.send('Performance.enable');
    for (let i = 0; i < 2; i++) await cdp.send('HeapProfiler.collectGarbage');
    const { metrics } = await cdp.send('Performance.getMetrics');
    const of = (name: string) => metrics.find((m) => m.name === name)?.value ?? 0;
    return { nodes: of('Nodes'), listeners: of('JSEventListeners'), heap: Math.round(of('JSHeapUsedSize') / 1e5) / 10 };
  }

  try {
    say(`seed ${seed}: ${finished} levels finished, ${language}, ${stays ? 'one page load' : 'loads pages'}${touch ? ', touch screen' : ''}${signsUp ? ', signed in' : ''}`);
    await page.goto('/');
    await page.locator('main').first().waitFor();
    if (signsUp) {
      await spa('/profile/settings');
      await account(page, 'up', 'ada', 'correct horse');
      await page.getByTestId('recovery-done').click();
      await spa('/');
    }
    let before: Awaited<ReturnType<typeof weigh>> | null = null;
    for (let step = 1; step <= steps && problems.length === 0; step++) {
      try {
        await oneStep(step);
      } catch (e) {
        fail(`step ${step} stopped: ${String(e).split('\n').slice(0, 4).join(' ')}`);
      }
      if (problems.length === 0) await look(`after step ${step}`);
      // Only Chromium says what a tab holds.
      if (stays && step === Math.floor(steps / 3) && browser.browserType().name() === 'chromium') before = await weigh();
    }
    if (before && problems.length === 0) {
      const after = await weigh();
      say(`the tab: ${JSON.stringify(before)} then ${JSON.stringify(after)}`);
      if (after.nodes > before.nodes + 7000) fail(`the tab keeps old pages: ${before.nodes} nodes, then ${after.nodes}`);
      if (after.listeners > before.listeners * 1.5 + 100) fail(`the tab keeps listeners: ${before.listeners}, then ${after.listeners}`);
      if (after.heap > before.heap * 1.5 + 10) fail(`the tab grows: ${before.heap} MB, then ${after.heap} MB`);
    }
  } finally {
    await context.close().catch(() => undefined);
  }
  if (problems.length) throw new Error(`${problems.join('\n')}\n--- what happened\n${story.slice(-40).join('\n')}`);
}
