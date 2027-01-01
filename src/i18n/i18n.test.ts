import { GUIDES } from '../site/guides';
import { codeSpans as spansOf } from '../core/codeText';
import { describe, expect, it } from 'vitest';
import { DIFFERENCES, FIRST_STEPS, STARTER, TROUBLE } from '../core/realVim';
import { ALL_LEVELS as PATH_LEVELS } from '../levels';
import { FRESH } from '../levels/fresh';
import { enPages } from './en-pages';
import { zhTW } from './zh-TW';
import { loc, pickLocale, setLocale } from './index';
import { levelTexts } from './levelTexts';
import { ZH_LEVELS } from './zh-TW-levels';

const codeSpans = (s: string) => spansOf(s).sort();

const ALL_LEVELS = [...PATH_LEVELS, ...FRESH];

describe('locale', () => {
  it('follows the setting, else the browser, else English', () => {
    expect(pickLocale('en', ['zh-TW'])).toBe('en');
    expect(pickLocale('zh-TW', ['en-US'])).toBe('zh-TW');
    expect(pickLocale('auto', ['zh-TW', 'en'])).toBe('zh-TW');
    expect(pickLocale('auto', ['zh-Hant-HK'])).toBe('zh-TW');
    expect(pickLocale('auto', ['zh-CN'])).toBe('zh-TW');
    expect(pickLocale('auto', ['en-GB', 'zh-TW'])).toBe('en');
    expect(pickLocale('auto', ['fr', 'zh-TW'])).toBe('zh-TW');
    expect(pickLocale('auto', ['fr'])).toBe('en');
    expect(pickLocale('auto', [])).toBe('en');
  });

  it('falls back to English for level text without a translation', async () => {
    await setLocale('zh-TW');
    expect(loc({ en: 'not translated' })).toBe('not translated');
    expect(loc({ en: 'Type some text' })).toBe('輸入一些文字');
    expect(loc({ en: 'Type some text', 'zh-TW': 'inline wins' })).toBe('inline wins');
    await setLocale('en');
    expect(loc({ en: 'Type some text' })).toBe('Type some text');
  });
});

describe('Traditional Chinese level text', () => {
  const table = ZH_LEVELS;
  const all = new Set(ALL_LEVELS.flatMap(levelTexts));

  it('translates every text in every level', () => {
    expect([...all].filter((s) => !table[s])).toEqual([]);
  });

  it('has no leftover translations for text that no longer exists', () => {
    expect(Object.keys(table).filter((s) => !all.has(s))).toEqual([]);
  });

  it('keeps every command in backticks exactly as in English', () => {
    const bad = [...all].filter((s) => table[s] && codeSpans(s).join('\u0000') !== codeSpans(table[s]!).join('\u0000'));
    expect(bad).toEqual([]);
  });
});

describe('Traditional Chinese interface', () => {
  it('explains the same commands as English', () => {
    expect(Object.keys(zhTW.coach.command).sort()).toEqual(Object.keys(enPages.coach.command).sort());
  });

  it('builds coach sentences without missing parts', () => {
    const lines = [
      zhTW.coach.missed(['w']),
      zhTW.coach.missed(['count', 'f']),
      zhTW.coach.tip({ kind: 'compare', player: 9, recommended: 4, betterKeys: ['f', 'x'], missed: [] } as never),
      zhTW.home.dailyCounts(4, 3),
      zhTW.modeLabel.daily('初學', '2026-12-01'),
    ];
    for (const l of lines) expect(l).not.toMatch(/undefined|NaN/);
    expect(zhTW.coach.missed(['w'])).toBe('這裡可以用 `w`，它會往右跳到下一個字的開頭。');
  });
});

/** Every string of a nested object; functions as their source, which holds their words. */
function strings(x: unknown): string[] {
  if (typeof x === 'string') return [x];
  if (typeof x === 'function') return [String(x)];
  return x && typeof x === 'object' ? Object.values(x).flatMap(strings) : [];
}

// docs/wording.md: one word for one thing, from the first level to the last page.
describe('agreed terms', () => {
  it('are the only ones used in Chinese', () => {
    const avoid = /插入模式|一般模式|運算子|變更|撤銷|還原|記號|匹配|區塊選取|空格|互換|對調|連接埠|每日挑戰|往前|往後/;
    const page = [FIRST_STEPS, DIFFERENCES, TROUBLE, STARTER, GUIDES];
    expect([...Object.values(ZH_LEVELS), ...strings(zhTW), ...strings(page)].filter((s) => avoid.test(s))).toEqual([]);
  });

  it('are the only ones used in English levels', () => {
    const avoid = /\bEx commands?|\boperators?\b|\bblank line|\byanks?\b/i;
    const intro = 'Need another line that is almost the same? Do not type it again: `yy` copies the line. `y` and a motion copies only that part (Vim says yank).';
    expect(ALL_LEVELS.flatMap(levelTexts).filter((s) => s !== intro && avoid.test(s))).toEqual([]);
    expect(strings(GUIDES).filter((s) => avoid.test(s))).toEqual([]);
  });
});
