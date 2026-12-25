import { readFileSync, statSync } from 'node:fs';
import fontverter from 'fontverter';
import { describe, expect, it } from 'vitest';
import { builtCss, charsOf, cut, devCss, drawnBy, isHan, isText, parts, partsOf, rangeOf } from './cut';
import { FACES, type Face } from './faces';
import { zhTW } from '../i18n/zh-TW';
import { ZH_LEVELS } from '../i18n/zh-TW-levels';

/** A few characters of Huninn (justfont, SIL Open Font License), only for these tests. Its licence is huninn-OFL.txt. */
const TEST: Face = { family: 'Test Face', file: 'test-only.woff2', licence: '', widthOfArial: 105 };

describe('characters', () => {
  it('finds the ones written as an escape too', () => {
    expect([...charsOf('按 \\u9375 \\u{5B57}\n')]).toEqual(['按', ' ', '鍵', '字']);
  });

  it('writes them as ranges', () => {
    expect(rangeOf('cab一丁三')).toBe('U+61-63,U+4E00-4E01,U+4E09');
  });

  it('puts every character of the texts in one part', () => {
    const list = parts();
    const all = list.flatMap((p) => [...p.chars]);
    expect(new Set(all).size).toBe(all.length);
    const texts = JSON.stringify([zhTW, Object.values(ZH_LEVELS)]) + zhTW.touch.friend(3);
    expect([...charsOf(texts)].filter((c) => isText(c) && !all.includes(c))).toEqual([]);
    for (const p of list.slice(1)) expect([...p.chars].filter((c) => !isHan(c)), p.name).toEqual([]);
  });

  it('an old list of what players see first leaves nothing out', () => {
    const all = charsOf('關卡刪除一個字Vim→');
    const used = new Map([...'關卡一個字'].map((c, i) => [c, 9 - i]));
    const list = partsOf(all, used, { home: '關舊', start: '關卡' });
    expect(Object.fromEntries(list.slice(1).map((p) => [p.name, p.chars]))).toEqual({ home: '關', start: '卡', levels: '刪除', rest1: '一個字' });
    expect(list[0]!.chars).toContain('→');
  });
});

describe('cutting', () => {
  it('knows what a typeface can draw', async () => {
    const drawn = await drawnBy(readFileSync('src/fonts/test-only.woff2'));
    expect([...'Vim刪除一個字，。關卡'].filter((c) => !drawn.has(c))).toEqual([]);
    expect(drawn.has('貓')).toBe(false);
  });

  it('keeps the asked characters and the notice of the makers, and nothing else', async () => {
    const file = await cut(TEST, { name: 'home', chars: '刪字貓', range: '' });
    const small = readFileSync(file);
    expect([...(await drawnBy(small))].sort()).toEqual(['刪', '字']);
    expect(statSync(file).size).toBeLessThan(statSync('src/fonts/test-only.woff2').size);
    // The names in a typeface are written with two bytes a letter.
    const names = (await fontverter.convert(small, 'truetype')).toString('latin1').replaceAll('\0', '');
    expect(names).toContain('SIL Open Font License');
  });

  it('writes a rule for each part, with the words shown meanwhile in the player\'s own typeface', async () => {
    const css = await builtCss([TEST]);
    const rules = css.match(/@font-face\{[^}]*\}/g)!;
    expect(rules).toHaveLength(parts().length + 1);
    expect(rules.slice(0, -1).every((r) => r.includes('font-display:swap') && r.includes('unicode-range:U+') && r.includes("'Test Face'"))).toBe(true);
    expect(rules.at(-1)).toContain("'Test Face Fallback'");
    expect(rules.at(-1)).toContain('size-adjust:105%');
    expect(devCss([TEST])).toContain('/src/fonts/test-only.woff2');
    expect(await builtCss([])).toBe('');
  });
});

it.each(FACES)('$family $weight draws every Chinese character of the texts', async (face) => {
  const drawn = await drawnBy(readFileSync(`src/fonts/${face.file}`));
  expect(parts().flatMap((p) => [...p.chars]).filter((c) => isText(c) && !drawn.has(c)).join('')).toBe('');
  expect(readFileSync(`src/fonts/${face.licence}`, 'utf8')).toMatch(/Open Font License/i);
});
