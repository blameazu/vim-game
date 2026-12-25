/**
 * Pictures of the real game for the README and for link previews. Run after a change of look:
 *   npx vite build && npx vite preview --port 4199 --strictPort   (in another terminal)
 *   npx vite-node scripts/shots.ts
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium, type Locator, type Page } from '@playwright/test';
import { LEVELS } from '../src/levels';
import { dailyRound } from '../src/core/endlessDaily';

const BASE = process.env.SHOTS_URL ?? 'http://localhost:4199/';
const DATE = '2026-12-23';
const PW: Record<string, string> = { '<Esc>': 'Escape', '<CR>': 'Enter', '<Space>': 'Space', '<BS>': 'Backspace' };
const press = async (page: Page, keys: readonly string[]) => {
  for (const k of keys) await page.keyboard.press(PW[k] ?? k);
};

mkdirSync('shots', { recursive: true });
const browser = await chromium.launch();

async function open(locale: string, width = 1100, height = 900): Promise<Page> {
  const context = await browser.newContext({ locale, viewport: { width, height }, deviceScaleFactor: 1.5, reducedMotion: 'reduce', serviceWorkers: 'block' });
  const page = await context.newPage();
  await page.clock.setFixedTime(new Date(`${DATE}T12:00:00Z`));
  const best = Object.fromEntries(LEVELS.slice(0, 40).map((l) => [l.id, { levelVersion: l.version, stars: 3, keys: l.recommended.keys.length }]));
  await page.addInitScript((save) => localStorage.setItem('vim-path-coach/save', save), JSON.stringify({ version: 1, records: [], best }));
  return page;
}

const font = (file: string) => `url(data:font/woff2;base64,${readFileSync(`src/fonts/${file}`).toString('base64')})`;

/** A 1200x630 link preview: a line in each language over a real piece of the screen. */
async function card(from: Page, name: string, title: string, sub: string, part: Locator): Promise<void> {
  const piece = (await part.screenshot()).toString('base64');
  const context = await browser.newContext({ viewport: { width: 1200, height: 630 } });
  const page = await context.newPage();
  await page.setContent(`<style>
    @font-face { font-family: Title; src: ${font('Cubic_11.woff2')}; }
    @font-face { font-family: Words; src: ${font('Huninn-Regular.woff2')}; }
    body { margin: 0; width: 1200px; height: 630px; box-sizing: border-box; padding: 48px 56px; background: linear-gradient(#8ecbe6 78%, #7dbb4e 78%); color: #23213d; font-family: Words; display: flex; flex-direction: column; }
    .logo { font: 36px Title; } .logo b { color: #17633f; }
    h1 { margin: 26px 0 8px; font: 72px/1.15 Title; }
    p { margin: 0 0 30px; font-size: 27px; }
    img { width: 1088px; max-height: 330px; object-fit: contain; object-position: top left; }
  </style><div class="logo"><b>&gt;_</b> Vim Path Coach</div><h1>${title}</h1><p>${sub}</p><img src="data:image/png;base64,${piece}">`);
  await page.waitForFunction(() => document.images[0]!.complete);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `public/${name}.png` });
  await context.close();
  await from.bringToFront();
}

for (const locale of ['en', 'zh-TW']) {
  const page = await open(locale);
  const level = LEVELS.find((l) => l.id === 'move-w-b')!;
  await page.goto(`${BASE}levels/${level.id}`);
  await page.locator('.cm-content').waitFor();
  await press(page, level.recommended.keys.slice(0, 3));
  await page.screenshot({ path: `shots/${locale}-level.png` });
  // A play that walks letter by letter first, so the coach has something to say.
  await page.keyboard.press('F2');
  await press(page, ['l', 'l', 'l', 'l', 'l', 'l', 'w', 'w', 'j', 'w', 'w', 'b', 'b']);
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `shots/${locale}-result.png` });
  if (locale === 'en') await card(page, 'social', 'Learn Vim by playing', '邊玩邊學 Vim，教練告訴你哪幾鍵多按了', page.locator('.replays'));
  await page.goto(`${BASE}endless/daily?date=${DATE}&vs=80`);
  await page.locator('.cm-content').waitFor();
  for (let i = 0; i < 7; i++) {
    await press(page, dailyRound(DATE, i).best);
    await page.waitForTimeout(700);
  }
  await page.screenshot({ path: `shots/${locale}-daily.png` });
  if (locale === 'en') await card(page, 'social-daily', 'Can you beat this?', 'The same 25 rounds for everyone today · 今日一組，來比誰快', page.locator('.editor-wrap'));
  await page.context().close();
}
await browser.close();
