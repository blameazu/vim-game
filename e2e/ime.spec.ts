import type { Page } from '@playwright/test';
import { devtools, test, expect, openLevel, readSave, unlockLevels } from './fixtures';
import { LEVELS } from '../src/levels';

// An input method left on (Bopomofo, Pinyin...): the browser hides the letter and starts a composition,
// for as long as a text field has the focus.
const CODES: Record<string, [string, boolean]> = {};
for (const c of 'abcdefghijklmnopqrstuvwxyz') {
  CODES[c] = [`Key${c.toUpperCase()}`, false];
  CODES[c.toUpperCase()] = [`Key${c.toUpperCase()}`, true];
}
for (const [code, both] of Object.entries({ Backquote: '`~', Digit1: '1!', Digit2: '2@', Digit3: '3#', Digit4: '4$', Digit5: '5%', Digit6: '6^', Digit7: '7&', Digit8: '8*', Digit9: '9(', Digit0: '0)', Minus: '-_', Equal: '=+', BracketLeft: '[{', BracketRight: ']}', Backslash: '\\|', Semicolon: ';:', Quote: '\'"', Comma: ',<', Period: '.>', Slash: '/?' })) {
  CODES[both[0]!] = [code, false];
  CODES[both[1]!] = [code, true];
}
const NAMED: Record<string, string> = { '<Esc>': 'Escape', '<CR>': 'Enter', '<Space>': 'Space', '<BS>': 'Backspace' };

async function pressWithIme(page: Page, keys: readonly string[]): Promise<void> {
  const cdp = await devtools(page);
  for (const k of keys) {
    const ctrl = /^<C-(.)>$/.exec(k)?.[1];
    const [code, shift] = NAMED[k] ? [NAMED[k], false] : CODES[ctrl ?? k]!;
    const inField = await page.evaluate(() => {
      const a = document.activeElement as HTMLElement;
      return a.isContentEditable || (a instanceof HTMLInputElement && a.type === 'text');
    });
    const modifiers = (shift ? 8 : 0) + (ctrl ? 2 : 0);
    if (inField) {
      await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Process', code, windowsVirtualKeyCode: 229, modifiers });
      // The composition goes to whatever still is a text field after that key.
      await cdp.send('Input.imeSetComposition', { text: 'ㄨ', selectionStart: 1, selectionEnd: 1 }).catch(() => {});
    } else {
      const key = NAMED[k] === 'Space' ? ' ' : (NAMED[k] ?? ctrl ?? k);
      const vk = { Escape: 27, Enter: 13, Space: 32, Backspace: 8 }[NAMED[k] ?? ''] ?? k.toUpperCase().charCodeAt(0);
      await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key, code, windowsVirtualKeyCode: vk, modifiers });
    }
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Process', code, modifiers });
  }
}

const some = (f: (keys: string) => boolean) => LEVELS.filter((l) => f(l.recommended.keys.join('')));
const picked = [
  LEVELS[0]!,
  ...some((k) => /^[^:/]*A.*<Esc>/.test(k)).slice(0, 2),
  ...some((k) => k.includes(':s/')).slice(0, 2),
  ...some((k) => k.includes('/') && k.includes('<CR>') && !k.includes(':')).slice(0, 1),
  ...some((k) => k.includes('gc<CR>')).slice(0, 1),
  ...some((k) => k.includes('q') && k.includes('@')).slice(0, 1),
  ...some((k) => k.includes('<C-v>')).slice(0, 2),
  ...some((k) => k.includes('<C-r>')).slice(0, 3),
];
for (const level of new Set(picked)) {
  test(`${level.id}: playable with an input method left on (${level.recommended.keys.join('')})`, async ({ page }) => {
    await unlockLevels(page, LEVELS.indexOf(level));
    await openLevel(page, level.id);
    await pressWithIme(page, level.recommended.keys);
    await expect(page.getByTestId('result')).toBeVisible();
    const rec = (await readSave(page)).records.at(-1);
    expect(rec.keys.map((k: { key: string }) => k.key)).toEqual(level.recommended.keys);
    expect(rec.stars).toBe(3);
  });
}

// An input method with nothing to convert leaves Tab alone.
test('Tab is Ctrl-i with an input method left on', async ({ page }) => {
  const level = LEVELS.find((l) => l.newCommands.some((c) => c.keys === '<C-i>'))!;
  await unlockLevels(page, LEVELS.length);
  await openLevel(page, level.id);
  await pressWithIme(page, level.recommended.keys.slice(0, -1));
  expect(level.recommended.keys.at(-1)).toBe('<C-i>');
  await page.keyboard.press('Tab');
  await expect(page.getByTestId('result')).toBeVisible();
  expect((await readSave(page)).records.at(-1).keys.map((k: { key: string }) => k.key)).toEqual(level.recommended.keys);
});

test('a Cyrillic keyboard plays by the place of the keys', async ({ page }) => {
  await openLevel(page, LEVELS[0]!.id);
  const ru: Record<string, string> = { i: 'ш', V: 'М', m: 'ь' };
  for (const k of LEVELS[0]!.recommended.keys) {
    if (k === '<Esc>') await page.keyboard.press('Escape');
    else await page.locator('.cm-content').evaluate((el, [key, code, shiftKey]) => el.dispatchEvent(new KeyboardEvent('keydown', { key: key as string, code: code as string, shiftKey: shiftKey as boolean, bubbles: true, cancelable: true })), [ru[k]!, ...CODES[k]!] as const);
  }
  await expect(page.getByTestId('result')).toBeVisible();
});
