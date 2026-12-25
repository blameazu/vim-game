import { test, expect, unlockLevels, openLevel } from './fixtures';
import { LEVELS } from '../src/levels';

// Player report: typing fast in Insert mode lost letters (keys were counted, text was not).
test('fast typing in Insert mode keeps every letter', async ({ page }) => {
  await unlockLevels(page, LEVELS.findIndex((l) => l.id === 'append-a'));
  await openLevel(page, 'append-a');
  await page.keyboard.press('A');
  await expect(page.getByTestId('mode')).toHaveText('-- INSERT --');
  const text = ' // quick brown fox jumps';
  // Send all keys without waiting between them, the way a fast typist's keys arrive.
  await Promise.all([...text].map((c) => page.keyboard.press(c === ' ' ? 'Space' : c)));
  await expect(page.getByTestId('key-count')).toHaveText(String(1 + text.length));
  await expect(page.locator('.cm-line').first()).toHaveText('let tota = 10' + text);
  // A slow main thread (a busy page) must not lose letters either.
  await page.evaluate(() => {
    const t = performance.now();
    setTimeout(() => {
      while (performance.now() - t < 300);
    });
  });
  await Promise.all([...'!?'].map((c) => page.keyboard.press(c)));
  await expect(page.locator('.cm-line').first()).toHaveText('let tota = 10' + text + '!?');
});

// Firefox can deliver the text of a key press after other tasks have run; the
// old guard had already forgotten the key by then and dropped the letter.
test('text that arrives a moment after its key press is kept', async ({ page }) => {
  await unlockLevels(page, LEVELS.findIndex((l) => l.id === 'append-a'));
  await openLevel(page, 'append-a');
  await page.keyboard.press('A');
  await expect(page.getByTestId('mode')).toHaveText('-- INSERT --');
  await page.evaluate(async () => {
    const el = document.querySelector('.cm-content') as HTMLElement;
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', code: 'KeyZ', bubbles: true, cancelable: true }));
    await new Promise((r) => setTimeout(r, 30));
    document.execCommand('insertText', false, 'z');
  });
  await expect(page.locator('.cm-line').first()).toHaveText('let tota = 10z');
  // Text with no key press at all is still blocked.
  await page.keyboard.insertText('q');
  await expect(page.locator('.cm-line').first()).toHaveText('let tota = 10z');
});

// CI ran into this now and then, and so would a held key on a slow computer: when the keys leave the browser no moment in
// between, an effect that sets state after every key looks like an endless loop to React, which then stops the game.
for (const path of ['/levels/task-readme', '/endless']) {
  test(`a hundred keys without a pause between them do not stop the game: ${path}`, async ({ page }) => {
    await unlockLevels(page, LEVELS.length);
    await page.goto(path);
    await expect(page.locator('.cm-content')).toBeFocused();
    await page.evaluate(async () => {
      const el = document.querySelector('.cm-content')!;
      for (let i = 0; i < 100; i++) {
        const key = i % 2 ? 'h' : 'l';
        el.dispatchEvent(new KeyboardEvent('keydown', { key, code: `Key${key.toUpperCase()}`, bubbles: true, cancelable: true }));
        // React draws in a moment like this one, before any timer or message.
        for (let n = 0; n < 5; n++) await Promise.resolve();
      }
    });
    await expect(page.locator('.cm-content')).toBeVisible();
    if (path !== '/endless') await expect(page.getByTestId('key-count')).toHaveText('100');
  });
}
