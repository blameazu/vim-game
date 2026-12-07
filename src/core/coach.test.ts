import { describe, expect, it } from 'vitest';
import { coach, segmentByGoal } from './coach';
import { parseKeys } from './keys';
import { STAGE1_LEVELS } from '../levels/stage1';
import { en } from '../i18n/en';

const [hjkl, wb, e, edges, mix] = STAGE1_LEVELS as [any, any, any, any, any];

describe('segmentByGoal', () => {
  it('splits keys by target', () => {
    const { ranges } = segmentByGoal(wb, parseKeys('wwwjwwbb'));
    expect(ranges).toEqual([
      { from: 0, to: 3 },
      { from: 3, to: 6 },
      { from: 6, to: 8 },
    ]);
  });
});

describe('coach', () => {
  it('praises a path that matches the recommended one', () => {
    const r = coach(hjkl, hjkl.recommended.keys, hjkl.recommended.keys, 9);
    expect(r.tip).toMatchObject({ kind: 'matched', isShortest: true });
  });

  it('spots repeated single steps and suggests the word motion', () => {
    // Reach "jump" with l x11 instead of www.
    const player = parseKeys('lllllllllll' + 'jwwbb');
    const r = coach(wb, player, wb.recommended.keys);
    expect(r.tip).toMatchObject({ kind: 'improve', goal: 1, pattern: 'repeat', repeatKey: 'l', repeatCount: 11, why: 'w' });
    expect(r.playerRange).toEqual({ from: 0, to: 11 });
    expect(r.betterRange).toEqual({ from: 0, to: 3 });
    const text = en.coach.tip(r.tip);
    expect(text).toContain('pressed `l` 11 times');
    expect(text).toContain('`www` gets there in 3 keys');
  });

  it('reports backtracking when there is no long run', () => {
    const r = coach(e, parseKeys('eeeeb' + 'eeeje').concat([]), e.recommended.keys);
    // eee -> (0,10) goal 1 after 3 keys; then e (14) b (12) e (14) e (17) e (23) -> goal 2 with a step back
    expect(r.tip).toMatchObject({ kind: 'improve', goal: 2, pattern: 'backtrack', why: 'e' });
  });

  it('explains $ + j (sticky column)', () => {
    // After $, the player steps left, goes down and walks right 30 times.
    const player = parseKeys('$' + 'hj' + 'l'.repeat(30) + '0j$');
    const r = coach(edges, player, edges.recommended.keys);
    expect(r.tip).toMatchObject({ kind: 'improve', goal: 2, pattern: 'repeat', why: 'sticky', betterKeys: ['j'] });
  });

  it('explains w wrapping to the next line', () => {
    const player = parseKeys('j$bb' + 'j$' + 'j' + 'h'.repeat(21) + '$b');
    const r = coach(mix, player, mix.recommended.keys);
    expect(r.tip.kind).toBe('improve');
    if (r.tip.kind === 'improve') {
      expect(r.tip.goal).toBe(3);
      expect(r.tip.why).toBe('wrapW');
    }
  });

  it('celebrates beating the recommended path', () => {
    const r = coach(hjkl, parseKeys('lll'), parseKeys('llll'), 3);
    expect(r.tip).toMatchObject({ kind: 'beat', isShortest: true });
  });

  it('always produces one or two short sentences', () => {
    const r = coach(wb, parseKeys('lllllllllll' + 'jwwbb'), wb.recommended.keys);
    const tip = en.coach.tip(r.tip);
    const why = r.tip.kind === 'improve' ? en.coach.why[r.tip.why] : '';
    expect((tip + ' ' + why).split(/[.!](\s|$)/).filter((s) => s.trim()).length).toBeLessThanOrEqual(3);
  });
});
