import { devices, type Page } from '@playwright/test';
import { LEVELS } from '../src/levels';
import { expect, test } from './fixtures';

// A phone: a touch screen, no mouse, no keyboard (stage 81).
const { defaultBrowserType: _, ...pixel } = devices['Pixel 7'];
test.use({ ...pixel });

const PAGES = ['', `levels/${LEVELS[0]!.id}`, 'endless', 'endless/daily', 'windows', 'before-dark', 'chapters', 'real-vim', 'profile', 'profile/records', 'profile/settings'];
const FIRST = `levels/${LEVELS[0]!.id}`;

/** Records what the page hands to the share sheet; `closed`: the player closes it without choosing. */
const fakeShare = (page: Page, closed = false) =>
  page.addInitScript((closed) => {
    const w = window as unknown as { shared: unknown[] };
    w.shared = [];
    navigator.share = (data) => {
      w.shared.push(data);
      return closed ? Promise.reject(new DOMException('closed', 'AbortError')) : Promise.resolve();
    };
  }, closed);

/** What a phone's keyboard sends for every letter: no name, no physical key. */
const screenKey = (page: Page) =>
  page.locator('.cm-content').evaluate((el) => el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Unidentified', code: '', keyCode: 229, bubbles: true, cancelable: true })));

for (const [name, viewport] of [['upright', { width: 360, height: 740 }], ['on its side', { width: 740, height: 360 }]] as const) {
  test.describe(name, () => {
    // Set before the page opens: with a phone's settings, Playwright's Firefox hangs when it is resized later.
    test.use({ viewport });
    test(`a phone ${name}: nothing is cut off or too small to tap`, async ({ page }) => {
      for (const path of PAGES) {
        await page.goto(`/${path}`);
        await expect(page.locator('h1').first()).toBeAttached();
        const bad = await page.evaluate(() => {
          const small = [...document.querySelectorAll('button, .nav-link, summary, select')].filter((e) => {
            const r = e.getBoundingClientRect();
            return r.width > 0 && r.height < 43.5;
          });
          const cut = [...document.querySelectorAll('.level-title')].filter((e) => e.scrollWidth > e.clientWidth + 1);
          return { wider: document.documentElement.scrollWidth - innerWidth, small: small.map((e) => e.textContent), cut: cut.map((e) => e.textContent) };
        });
        expect(bad, path).toEqual({ wider: 0, small: [], cut: [] });
      }
    });
  });
}

test('the first visit says what the game is, why it needs a computer, and sends the link there', async ({ page }) => {
  await fakeShare(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Learn Vim by playing.');
  const send = page.getByTestId('keyboard-note-send');
  await expect(send).toHaveText('Send the link to my computer');
  await expect(send).toBeInViewport({ ratio: 1 });
  // Sending the link is the one filled button; playing is still possible.
  await expect(page.locator('.btn-primary:visible')).toHaveCount(1);
  await expect(page.getByTestId('continue')).toBeVisible();
  await send.tap();
  expect(await page.evaluate(() => (window as unknown as { shared: { url: string }[] }).shared.map((s) => new URL(s.url).pathname))).toEqual(['/']);
  await page.getByTestId('note-chapters').tap();
  await expect(page).toHaveURL(/\/chapters$/);
  // Pages for reading work here, so they do not repeat it.
  await expect(page.getByTestId('keyboard-note')).toHaveCount(0);
});

test('a link to the daily set names the friend, and the same link goes to the computer', async ({ page, context, browserName }) => {
  // Playwright's Firefox knows no clipboard permission and does not need one.
  if (browserName === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.addInitScript(() => Object.defineProperty(navigator, 'share', { value: undefined }));
  await page.goto('/endless/daily?date=2026-12-20&vs=80&s=2');
  await expect(page.getByTestId('keyboard-note')).toContainText('A friend did this set at 80 keys/min');
  await page.getByTestId('keyboard-note-send').tap();
  await expect(page.getByTestId('keyboard-note')).toContainText('Copied.');
  const url = new URL(await page.evaluate(() => navigator.clipboard.readText()));
  expect([url.searchParams.get('date'), url.searchParams.get('vs')]).toEqual(['2026-12-20', '80']);
});

test('closing the share sheet copies nothing and says nothing', async ({ page }) => {
  await fakeShare(page, true);
  await page.goto('/');
  await page.getByTestId('keyboard-note-send').tap();
  await expect(page.getByTestId('keyboard-note').getByRole('status').first()).toHaveText('');
});

test('the on-screen keyboard is told apart from a wrong input language', async ({ page }) => {
  await page.goto(`/${FIRST}`);
  await screenKey(page);
  await expect(page.locator('.hint')).toContainText('does not tell the game which key you pressed');
  await expect(page.getByTestId('keyboard-note-send')).toBeVisible();
});

test.describe('a tablet', () => {
  test.use({ viewport: { width: 820, height: 1180 } });
  test('a tablet with a real keyboard: the first key counts, nothing moves, and the note is gone from then on', async ({ page }) => {
    await page.goto(`/${FIRST}`);
    const editor = page.locator('.cm-editor');
    await expect(editor).toBeVisible();
    const top = async () => (await editor.boundingBox())!.y;
    const before = await top();
    await page.keyboard.press('i');
    await expect(page.locator('.mode')).toContainText('INSERT');
    await expect(page.getByTestId('keyboard-note')).toHaveText('✓ Keyboard found. You can play.', { useInnerText: true });
    expect(await top()).toBe(before);
    await page.goto('/');
    await expect(page.getByTestId('continue')).toHaveClass(/btn-primary/);
    await expect(page.getByTestId('keyboard-note')).toHaveCount(0);
  });
});

test('a key pressed while the page loads counts too', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('j');
  await expect(page.getByTestId('continue')).toHaveClass(/btn-primary/);
});

test('a key pressed on the home screen makes playing the next step', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('keyboard-note-send')).toBeVisible();
  await page.keyboard.press('j');
  await expect(page.getByTestId('keyboard-note')).toHaveText('✓ Keyboard found. You can play.');
  await expect(page.getByTestId('continue')).toHaveClass(/btn-primary/);
});
