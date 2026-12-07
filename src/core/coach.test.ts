import { describe, expect, it } from 'vitest';
import { coach, segmentByGoal, type CoachInput } from './coach';
import { parseKeys } from './keys';
import { simulate, type Frame } from './motions';
import { learnedCommands } from './progress';
import { LEVELS } from '../levels';
import { en } from '../i18n/en';
import type { Key, Level } from './types';

const byId = (id: string) => LEVELS.find((l) => l.id === id)!;
const learnedFor = (l: Level) => learnedCommands(LEVELS, LEVELS.indexOf(l));
const path = (l: Level, keys: Key[]) => ({ keys, frames: simulate(l.text, l.start, keys) });

function run(l: Level, player: string | Key[], extra: Partial<CoachInput> = {}) {
  const keys = typeof player === 'string' ? parseKeys(player) : player;
  return coach({
    level: l,
    learned: learnedFor(l),
    player: path(l, keys),
    better: path(l, l.recommended.keys),
    bestLength: l.best.keys.length,
    bestProven: l.best.proven,
    ...extra,
  });
}

const hjkl = byId('move-hjkl');
const wb = byId('move-w-b');
const e = byId('move-e');
const edges = byId('move-0-dollar');
const mix = byId('move-mix');

describe('segmentByGoal', () => {
  it('splits keys by target', () => {
    expect(segmentByGoal(wb, simulate(wb.text, wb.start, parseKeys('wwwjwwbb')))).toEqual([
      { from: 0, to: 3 },
      { from: 3, to: 6 },
      { from: 6, to: 8 },
    ]);
  });
});

describe('coach', () => {
  it('praises a path that matches the recommended one', () => {
    expect(run(hjkl, hjkl.recommended.keys).tip).toMatchObject({ kind: 'matched', isShortest: true });
  });

  it('spots repeated single steps and suggests a learned motion', () => {
    const r = run(wb, 'lllllllllll' + 'jwwbb');
    expect(r.tip).toMatchObject({ kind: 'segment', goal: 1, pattern: 'repeat', repeatKey: 'l', repeatCount: 11, why: 'w' });
    expect(r.playerRange).toEqual({ from: 0, to: 11 });
    expect(r.betterRange).toEqual({ from: 0, to: 3 });
    const text = en.coach.tip(r.tip);
    expect(text).toContain('pressed `l` 11 times');
    expect(text).toContain('`www` gets there in 3 keys');
  });

  it('reports backtracking when there is no long run', () => {
    expect(run(e, 'eeeeb' + 'eeeje').tip).toMatchObject({ kind: 'segment', goal: 2, pattern: 'backtrack', why: 'e' });
  });

  it('explains $ + j (sticky column)', () => {
    const r = run(edges, '$' + 'hj' + 'l'.repeat(30) + '0j$');
    expect(r.tip).toMatchObject({ kind: 'segment', goal: 2, pattern: 'repeat', why: 'sticky', betterKeys: ['j'] });
  });

  it('explains w wrapping to the next line', () => {
    const r = run(mix, 'j$bb' + 'j$' + 'j' + 'h'.repeat(21) + '$b');
    expect(r.tip).toMatchObject({ kind: 'segment', goal: 3, why: 'wrapW' });
  });

  it('suggests a count for repeated j once counts are learned', () => {
    const l = byId('counts');
    const r = run(l, 'jjjjj^4k6j');
    expect(r.tip.kind === 'segment' || r.tip.kind === 'habit').toBe(true);
    const keys = r.tip.kind === 'segment' ? r.tip.betterKeys : r.tip.kind === 'habit' ? r.tip.suggestion : [];
    expect(keys?.join('')).toMatch(/^5j/);
  });

  it('only suggests commands the player has learned', () => {
    // In chapter 1 only h j k l exist, so a run of l cannot be replaced by w.
    const l = byId('hjkl-route');
    const r = run(l, 'lllllhhllljjhhkllll');
    const text = JSON.stringify(r.tip);
    expect(text).not.toMatch(/"[wbe$0^]"/);
  });

  it('celebrates beating the recommended path and new best known paths', () => {
    expect(run(hjkl, 'lll', { better: path(hjkl, parseKeys('llll')), bestLength: 3 }).tip).toMatchObject({ kind: 'beat', isShortest: true });
    const s = byId('search');
    const r = run(s, '30w19w', { bestLength: 7, bestProven: false });
    expect(r.tip).toMatchObject({ kind: 'beat', newBest: true, isShortest: false });
  });

  it('spots repeated x and suggests d + motion', () => {
    const text = ['remove this word now'];
    const frames: Frame[] = [];
    let line = text[0]!;
    frames.push({ text: [line], cursor: { line: 0, ch: 7 }, mode: 'normal' });
    for (let i = 0; i < 5; i++) {
      line = line.slice(0, 7) + line.slice(8);
      frames.push({ text: [line], cursor: { line: 0, ch: 7 }, mode: 'normal' });
    }
    const l = byId('op-delete');
    const r = coach({
      level: l,
      learned: learnedFor(l),
      player: { keys: parseKeys('xxxxx'), frames },
      better: { keys: parseKeys('dw'), frames: frames.slice(0, 3) },
      bestLength: 2,
      bestProven: false,
    });
    expect(r.tip).toMatchObject({ kind: 'habit', habit: 'repeatX', count: 5, suggestion: ['d', 'w'] });
    expect(en.coach.tip(r.tip)).toContain('`dw` deletes the same text in 2 keys');
  });

  it('spots long Backspace runs in Insert mode', () => {
    const l = byId('op-change');
    const keys = parseKeys('wi<BS><BS><BS><BS><BS><BS>color<Esc>frcwblue<Esc>');
    const frames: Frame[] = keys.map((_, i) => ({
      text: l.text,
      cursor: { line: 0, ch: 4 },
      mode: i >= 2 && i < keys.length - 9 ? 'insert' : 'normal',
    }));
    frames.push({ text: l.kind === 'edit' ? l.target : l.text, cursor: { line: 0, ch: 0 }, mode: 'normal' });
    const r = coach({
      level: l,
      learned: learnedFor(l),
      player: { keys, frames },
      better: { keys: l.recommended.keys, frames },
      bestLength: l.best.keys.length,
      bestProven: false,
    });
    expect(r.tip).toMatchObject({ kind: 'habit', habit: 'insertBackspace', count: 6, why: 'cInstead' });
  });

  it('always produces one or two short sentences', () => {
    const r = run(wb, 'lllllllllll' + 'jwwbb');
    const tip = en.coach.tip(r.tip);
    const why = 'why' in r.tip ? en.coach.why[r.tip.why] : '';
    expect((tip + ' ' + why).split(/[.!](\s|$)/).filter((s) => s.trim()).length).toBeLessThanOrEqual(3);
  });

  it('explains , as the backward repeat, and does not mistake f, (find a comma) for it', () => {
    const l = byId('repeat-find');
    const r = run(l, 'f,;;F,');
    expect(r.tip).toMatchObject({ kind: 'segment', goal: 4, betterKeys: [','], why: 'repeatFindBack' });
    expect(en.coach.why.repeatFindBack).toContain('backward');
    // f, on its own is a find, not a repeat.
    const f = run(byId('repeat-find'), 'f,lf,;,');
    if (f.tip.kind === 'segment') expect(f.tip.why).not.toBe('repeatFindBack');
  });
});
