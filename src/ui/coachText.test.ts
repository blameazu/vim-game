import { describe, expect, it } from 'vitest';
import { splitCommands } from '../core/commands';
import { enPages } from '../i18n/en-pages';
import { zhTW } from '../i18n/zh-TW';
import { ALL_LEVELS } from '../levels';
import { FRESH } from '../levels/fresh';
import { parseKeys } from '../core/keys';
import { coachNext, coachWhy } from './coachText';

describe('when to use a command', () => {
  // Single steps, and the first keys of all, need no "when".
  const plain = new Set(['h', 'j', 'k', 'l', 'i', 'x', 'u', ':', ':wq', 'count', '_']);

  it('is known for every command a recommended path uses', () => {
    const used = new Set([...ALL_LEVELS, ...FRESH].flatMap((l) => splitCommands(l.recommended.keys).flatMap((c) => c.parts)));
    expect([...used].filter((c) => enPages.coach.command[c] && !plain.has(c) && !enPages.coach.when[c])).toEqual([]);
  });

  it('is there in both languages for the same commands', () => {
    expect(Object.keys(zhTW.coach.when).sort()).toEqual(Object.keys(enPages.coach.when).sort());
    expect(Object.keys(enPages.coach.when).filter((c) => !enPages.coach.command[c])).toEqual([]);
  });

  it('names the taught command the player did without, and nothing when it was used', () => {
    const level = ALL_LEVELS.find((l) => l.id === 'cgn-dot')!;
    const compare = { kind: 'compare' as const, player: 30, recommended: 12, betterKeys: [], missed: ['.', 'gn'] };
    expect(coachNext(compare, level, parseKeys('ciwentry<Esc>'))).toContain('`gn` when the same word needs the same change');
    expect(coachNext({ ...compare, missed: [] }, level, level.recommended.keys)).toBeNull();
    // The line above may compare / and *: this one still names what the level teaches.
    expect(coachNext(compare, level, parseKeys('ciwentry<Esc>/item<CR>'), '*')).toContain('`gn`');
  });

  it('says what a number does with G and |, not that it repeats them (stage 111)', () => {
    const tip = (missed: string[]) => ({ kind: 'compare' as const, player: 30, recommended: 7, betterKeys: [], missed });
    const at = (id: string) => ALL_LEVELS.find((l) => l.id === id)!;
    // 9G4G14G: the last line is not the point.
    expect(coachWhy(tip(['G', 'count']), '', at('stop-failed'))).toBe('You could have used `9G`, which goes to line 9: the number is the line number.');
    expect(coachWhy(tip(['count']), '', at('stop-failed'))).toContain('`9G`');
    expect(coachNext(tip(['G', 'count']), at('stop-failed'), ['j'])).toContain('`9G` when you know the number');
    expect(coachWhy(tip(['|', 'count']), '', at('move-column'))).not.toContain('3w');
    // Counts that do repeat are still told.
    expect(coachWhy(tip(['count']), '', at('counts'))).toContain('3w');
  });

  it('reads as one Chinese sentence', () => {
    expect(zhTW.coach.next(';', zhTW.coach.when[';']!)).toBe('`f` 找到同樣的字母，但還沒到你要的那一個，就用 `;`。');
    expect(zhTW.coach.next('w', zhTW.coach.when.w!)).toBe('要去的地方在右邊幾個字，就用 `w`。');
  });
});
