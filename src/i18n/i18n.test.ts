import { describe, expect, it } from 'vitest';
import { ALL_LEVELS } from '../levels';
import { en } from './en';
import { zhTW } from './zh-TW';
import { loc, pickLocale, setLocale } from './index';
import { levelTexts } from './levelTexts';
import { ZH_LEVELS } from './zh-TW-levels';

const codeSpans = (s: string) => [...s.matchAll(/`([^`]+)`/g)].map((m) => m[1]).sort();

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
    expect(Object.keys(zhTW.coach.command).sort()).toEqual(Object.keys(en.coach.command).sort());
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
    expect(zhTW.coach.missed(['w'])).toBe('你沒有用 `w`，它會跳到下一個字的開頭。');
  });
});
