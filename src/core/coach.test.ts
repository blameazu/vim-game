import { describe, expect, it } from 'vitest';
import { coach, editPieces, explainKeys, segmentByGoal, type CoachInput } from './coach';
import { parseKeys } from './keys';
import { simulate, type Frame } from './motions';
import { learnedCommands } from './progress';
import { splitCommands } from './commands';
import { ALL_LEVELS, LEVELS } from '../levels';
import { enPages } from '../i18n/en-pages';
import { zhTW } from '../i18n/zh-TW';
import { coachWhy } from '../ui/coachText';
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
    const text = enPages.coach.tip(r.tip);
    expect(text).toContain('pressed `l` 11 times');
    expect(text).toContain('`www` gets there in 3 keys');
  });

  it('does not blame a run of h when the better path also only steps with h j k l', () => {
    // Went toward target 3 first, then came back for target 2 with a run of h.
    const route = byId('hjkl-route');
    expect(run(route, 'lllll' + 'jlljhhhh' + 'kllll').tip).toMatchObject({ kind: 'segment', goal: 2, pattern: 'generic' });
  });

  it('reports backtracking when there is no long run', () => {
    expect(run(e, 'eeeeb' + 'eeeje').tip).toMatchObject({ kind: 'segment', goal: 2, pattern: 'backtrack', why: 'e' });
  });

  it('explains that j keeps the column across a short line', () => {
    const col = byId('hjkl-column');
    expect(run(col, 'jlj' + 'l'.repeat(11) + 'kk').tip).toMatchObject({ kind: 'segment', goal: 1, why: 'keepColumn', betterKeys: ['j', 'j'] });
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
    expect(enPages.coach.tip(r.tip)).toContain('`dw` deletes the same text in 2 keys');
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

  it('names the missed technique and explains it', () => {
    const r = run(wb, 'lllllllllll' + 'jwwbb');
    // The player used w later, so it is not "missed": the coach explains why w helps here.
    expect(r.tip).toMatchObject({ missed: [] });
    expect(coachWhy(r.tip, '')).toBe(enPages.coach.why.w);
    // A player who never pressed w is told it was missing.
    const never = coach({
      level: wb,
      learned: learnedFor(wb),
      player: path(wb, parseKeys('lllllllllll' + 'jlllllllllhhhhhhhhhh')),
      better: path(wb, wb.recommended.keys),
      bestLength: 8,
      bestProven: true,
    });
    expect(never.tip).toMatchObject({ missed: ['w'] });
    expect(coachWhy(never.tip, '')).toBe('You could have used `w`, which jumps to the start of the next word.');
  });

  it('on edit levels names the commands the recommended path uses and the player skipped', () => {
    const l = byId('op-till');
    const keys = parseKeys('fGi<BS><BS><BS><BS><BS><BS><BS><BS><BS><BS><BS><BS>Hi<Esc>');
    const frames: Frame[] = keys.map(() => ({ text: l.text, cursor: { line: 0, ch: 0 }, mode: 'normal' }));
    frames.push({ text: l.kind === 'edit' ? l.target : l.text, cursor: { line: 0, ch: 0 }, mode: 'normal' });
    const r = coach({
      level: l,
      learned: learnedFor(l),
      player: { keys, frames },
      better: { keys: l.recommended.keys, frames },
      bestLength: l.best.keys.length,
      bestProven: false,
    });
    expect(r.tip).toMatchObject({ kind: 'compare', missed: ['c', 't'] });
    expect(coachWhy(r.tip, '')).toBe(
      'You could have used `c` and `t`. `c` deletes what the motion after it moves over, then starts typing. `t` stops just before the letter you type after it.',
    );
  });

  it('keeps the explanation short', () => {
    for (const [lvl, keys] of [[wb, 'lllllllllll' + 'jwwbb'], [byId('repeat-find'), 'f,;;F,'], [edges, '$' + 'hj' + 'l'.repeat(30) + '0j$']] as const) {
      const r = run(lvl, keys);
      const text = enPages.coach.tip(r.tip) + ' ' + coachWhy(r.tip, '');
      expect(text.split(/[.!](\s|$)/).filter((x) => x.trim()).length, keys).toBeLessThanOrEqual(5);
    }
  });

  it('has a plain explanation for every command any level allows', () => {
    const names = new Set(ALL_LEVELS.flatMap((l) => [...l.allowed, ...(l.allowed.some((a) => a.startsWith(':')) ? [':'] : [])]));
    for (const n of names) expect(enPages.coach.command[n], n).toBeTruthy();
  });

  it('explains , as the backward repeat, and does not mistake f, (find a comma) for it', () => {
    const l = byId('repeat-find');
    const r = run(l, 'f,;;F,');
    expect(r.tip).toMatchObject({ kind: 'segment', goal: 4, betterKeys: [','], why: 'repeatFindBack', missed: [','] });
    const why = coachWhy(r.tip, '');
    expect(why).toBe('You could have used `,`, which repeats your last `f` or `t` jump backward.');
    expect(why).toContain('backward');
    expect(enPages.coach.why.repeatFindBack).toContain('backward');
    // f, on its own is a find, not a repeat.
    const f = run(byId('repeat-find'), 'f,lf,;,');
    if (f.tip.kind === 'segment') expect(f.tip.why).not.toBe('repeatFindBack');
  });

  it('does not claim a command was missed when the player used it elsewhere', () => {
    const frames: Frame[] = [];
    let line = 'message = "Good morning, Alice!"';
    const keys = parseKeys('fG' + 'x'.repeat(12) + 'iHi<Esc>');
    frames.push({ text: [line], cursor: { line: 0, ch: 0 }, mode: 'normal' }, { text: [line], cursor: { line: 0, ch: 0 }, mode: 'normal' });
    frames.push({ text: [line], cursor: { line: 0, ch: 11 }, mode: 'normal' });
    for (let i = 0; i < 12; i++) {
      line = line.slice(0, 11) + line.slice(12);
      frames.push({ text: [line], cursor: { line: 0, ch: 11 }, mode: 'normal' });
    }
    while (frames.length < keys.length + 1) frames.push({ text: ['message = "Hi, Alice!"'], cursor: { line: 0, ch: 12 }, mode: 'normal' });
    const l = byId('op-till');
    const r = coach({ level: l, learned: learnedFor(l), player: { keys, frames }, better: { keys: l.recommended.keys, frames }, bestLength: 8, bestProven: false });
    // f was used, so it is not "missed". The level is about c + t, so the coach names those
    // (not dfg, which teaches nothing this level is about).
    expect(r.tip).toMatchObject({ kind: 'compare', missed: ['c', 't'] });
    expect(coachWhy(r.tip, '')).toBe(
      'You could have used `c` and `t`. `c` deletes what the motion after it moves over, then starts typing. `t` stops just before the letter you type after it.',
    );
  });
});

describe('coach habits from stage 21', () => {
  // The cursor stays at the start of the text; each delete there takes a letter, or its line (dd).
  function runKeys(l: Level, player: string, learned: ReadonlySet<string> = learnedFor(l), topic?: ReadonlySet<string>) {
    const keys = parseKeys(player);
    const deletes = splitCommands(keys).filter((c) => c.parts.some((p) => ['d', 'dd', 'D', 'x'].includes(p)));
    let text = l.text;
    const frames: Frame[] = [...keys, ''].map((_, i) => {
      const d = deletes.find((c) => c.to === i);
      if (d) text = d.parts.includes('dd') ? text.slice(1) : [text[0]!.slice(1), ...text.slice(1)];
      return { text, cursor: { line: 0, ch: 0 }, mode: 'normal' as const };
    });
    return coach({
      level: l,
      learned,
      player: { keys, frames },
      better: { keys: l.recommended.keys, frames: [...l.recommended.keys, ''].map(() => frames[0]!) },
      bestLength: l.best.keys.length,
      bestProven: false,
      ...(topic ? { topic } : {}),
    });
  }

  it('spots delete then type and suggests c + the same motion', () => {
    const r = runKeys(byId('op-change'), 'wdwicolor<Space><Esc>frdwiblue<Esc>');
    expect(r.tip).toMatchObject({ kind: 'habit', habit: 'deleteThenType', count: 2, suggestion: ['c', 'w'], playerKeys: ['d', 'w', 'i'] });
    expect(r.playerRange).toEqual({ from: 1, to: 4 });
    expect(enPages.coach.tip(r.tip)).toBe('You deleted and then started typing with `dwi`. `cw` does both in 2 keys. You did this 2 times.');
  });

  it('turns x then i into s, dd then O into cc, D then a into C', () => {
    const xs = runKeys(byId('tool-x-s'), 'f)XjFnxitotal<Esc>');
    expect(xs.tip).toMatchObject({ habit: 'deleteThenType', suggestion: ['s'], playerKeys: ['x', 'i'] });
    const cc = [...LEVELS].reverse().find((l) => l.allowed.includes('cc') && l.allowed.includes('dd') && l.allowed.includes('O') && l.allowed.includes('C') && l.allowed.includes('D'))!;
    expect(runKeys(cc, 'hlhlhlhlhlhlhlhlhlhlddOnew<Esc>', learnedFor(cc), new Set()).tip).toMatchObject({ habit: 'deleteThenType', suggestion: ['c', 'c'] });
    expect(runKeys(cc, 'hlhlhlhlhlhlhlhlhlhlDanew<Esc>', learnedFor(cc), new Set()).tip).toMatchObject({ habit: 'deleteThenType', suggestion: ['C'] });
  });

  it('says nothing when c would type somewhere else than the delete and i did', () => {
    const l = byId('op-change');
    const tipFor = (player: string, start: [string[], number, number], deleted: [string[], number, number]) => {
      const keys = parseKeys(player);
      const at = keys.findIndex((k, i) => i > 0 && (k === 'i' || k === 'a'));
      const frames: Frame[] = [...keys, ''].map((_, i) => {
        const [text, line, ch] = i < at ? start : deleted;
        return { text, cursor: { line, ch }, mode: 'normal' as const };
      });
      return coach({ level: l, learned: new Set(['c', 's', 'd', 'x', 'C']), player: { keys, frames }, better: { keys: ['.'], frames: frames.slice(0, 2) }, bestLength: 1, bestProven: true, topic: new Set() }).tip;
    };
    const habit = { habit: 'deleteThenType' };
    expect(tipFor('dwiX<Space><Esc>', [['a bc d'], 0, 2], [['a d'], 0, 2])).toMatchObject(habit);
    // dw takes the space after the word too: cw would leave it.
    expect(tipFor('dwiX<Esc>', [['a bc d'], 0, 2], [['a d'], 0, 2])).not.toMatchObject(habit);
    // dw and x at the line end leave the cursor one letter back: i types before that letter.
    expect(tipFor('dwiX<Esc>', [['a bcd'], 0, 2], [['a '], 0, 1])).not.toMatchObject(habit);
    expect(tipFor('xiX<Esc>', [['abc'], 0, 2], [['ab'], 0, 1])).not.toMatchObject(habit);
    // dj takes whole lines; cj would leave an empty one.
    expect(tipFor('djiX<Esc>', [['a', 'b', 'c'], 0, 0], [['c'], 0, 0])).not.toMatchObject(habit);
    // After D the cursor steps back too, but a types after that letter: the same place as C.
    expect(tipFor('DaX<Esc>', [['abc'], 0, 1], [['a'], 0, 0])).toMatchObject(habit);
    // No z in the line: nothing was deleted.
    expect(tipFor('dfziX<Esc>', [['abc'], 0, 0], [['abc'], 0, 0])).not.toMatchObject(habit);
  });

  it('does not suggest a command the player has not learned, or when typing does not follow at once', () => {
    const l = byId('op-change');
    const noC = new Set([...learnedFor(l)].filter((c) => c !== 'c'));
    expect(runKeys(l, 'wdwicolor<Space><Esc>frdwiblue<Esc>', noC).tip).not.toMatchObject({ habit: 'deleteThenType' });
    expect(runKeys(l, 'wdwlicolor<Esc>').tip).not.toMatchObject({ habit: 'deleteThenType' });
  });

  it('spots the same change typed twice and suggests .', () => {
    const l = byId('dot-change');
    const r = runKeys(l, 'cwtotal<Esc>jcwtotal<Esc>0cwtotal<Esc>');
    expect(r.tip).toMatchObject({ kind: 'habit', habit: 'repeatChange', count: 3, suggestion: ['.'], playerKeys: parseKeys('cwtotal<Esc>') });
    expect(r.playerRange).toEqual({ from: 9, to: 26 });
    expect(enPages.coach.tip(r.tip)).toContain('After the first one, `.` repeats it in 1 key.');
  });

  it('does not call different changes, an undo in between, or changes without . learned a repeat', () => {
    const l = byId('dot-change');
    expect(runKeys(l, 'cwtotal<Esc>jcwsum<Esc>').tip).not.toMatchObject({ habit: 'repeatChange' });
    expect(runKeys(l, 'cwtotal<Esc>ucwtotal<Esc>').tip).not.toMatchObject({ habit: 'repeatChange' });
    const noDot = new Set([...learnedFor(l)].filter((c) => c !== '.'));
    expect(runKeys(l, 'cwtotal<Esc>jcwtotal<Esc>', noDot).tip).not.toMatchObject({ habit: 'repeatChange' });
  });

  it('explains paths with the new moves', () => {
    const fine = byId('move-ge');
    expect(run(fine, 'hhhhhhhhhhhhhhh').tip.kind).not.toBe('matched');
  });
});

describe('coach on edit levels, line by line (stage 24)', () => {
  const l = byId('again-count-dot');
  /** Frames whose cursor is on lines[i] before key i (the text does not matter here). */
  const framesOn = (keys: Key[], lineAt: (i: number) => number): Frame[] =>
    [...keys, ''].map((_, i) => ({ text: l.text, cursor: { line: lineAt(i), ch: 0 }, mode: 'normal' as const }));
  const down = (keys: Key[]) => keys.indexOf('j');
  const path = (s: string) => {
    const keys = parseKeys(s);
    return { keys, frames: framesOn(keys, (i) => (i > down(keys) ? 1 : 0)) };
  };

  it('cuts an edit path into moves plus one change, with the line of the change', () => {
    const p = path('cwnone<Esc>jF13.');
    expect(editPieces(p.keys, p.frames)).toEqual([
      { line: 0, from: 0, to: 7 },
      { line: 1, from: 7, to: 12 },
    ]);
  });

  it('numbers lines as in the starting text, also after lines were added or removed', () => {
    const at = (text: string[], line: number): Frame => ({ text, cursor: { line, ch: 0 }, mode: 'normal' });
    // dd takes b away, x is then pressed on c; o adds a line under c and x is pressed on it, then on d.
    const frames = [
      at(['a', 'b', 'cc', 'd'], 1), at(['a', 'b', 'cc', 'd'], 1), at(['a', 'cc', 'd'], 1), at(['a', 'c', 'd'], 1),
      at(['a', 'c', '', 'd'], 2), at(['a', 'c', '', 'd'], 2), at(['a', 'c', '', 'd'], 2), at(['a', 'c', '', 'd'], 3), at(['a', 'c', '', ''], 3),
    ];
    expect(editPieces(parseKeys('ddxo<Esc>xjx'), frames).map((p) => p.line)).toEqual([1, 2, 2, -1, 3]);
  });

  it('names the line with the most extra keys and both key lists', () => {
    const r = coach({ level: l, learned: learnedFor(l), player: path('cwnone<Esc>jF1c3wnone<Esc>'), better: path(l.recommended.keys.join('')), bestLength: 12, bestProven: false });
    expect(r.tip).toMatchObject({ kind: 'editLine', line: 2, playerKeys: parseKeys('jF1c3wnone<Esc>'), betterKeys: parseKeys('jF13.') });
    expect(r.playerRange).toEqual({ from: 7, to: 18 });
    expect(r.betterRange).toEqual({ from: 7, to: 12 });
    expect(enPages.coach.tip(r.tip)).toBe('To change line 2, you used 11 keys (`jF1c3wnone<Esc>`). The recommended path uses 5 keys there: `jF13.`.');
  });

  it('stays quiet when every change is on one line, and lets a habit speak first', () => {
    const one = byId('op-change');
    const keys = parseKeys('wcwcolor<Esc>hhhhllllfrcwblue<Esc>');
    const flat = { keys, frames: framesOn(keys, () => 0) };
    const better = { keys: one.recommended.keys, frames: framesOn(one.recommended.keys, () => 0) };
    expect(coach({ level: one, learned: learnedFor(one), player: flat, better, bestLength: 18, bestProven: false }).tip.kind).not.toBe('editLine');
    // dw three times, then i, on line 2: a habit names those keys instead of the line.
    const r = coach({ level: l, learned: learnedFor(l), player: path('cwnone<Esc>jF1dwdwdwinone<Esc>'), better: path(l.recommended.keys.join('')), bestLength: 12, bestProven: false, topic: new Set() });
    expect(r.tip.kind).toBe('habit');
  });
});

describe('coach habits from stage 27', () => {
  const l = byId('survive-x'); // any edit level whose recommended path does not use Visual mode
  type S = [Frame['mode'], number, number, string[]?, boolean?];
  const lines = ['one two three', 'b', 'c', 'd', 'e'];
  /** One state per frame: mode, cursor, and the text when it changed. */
  function framesOf(states: S[]): Frame[] {
    let text = lines;
    return states.map(([mode, line, ch, t, wq]) => {
      if (t) text = t;
      return { text, cursor: { line, ch }, mode, ...(wq ? { wq: true } : {}) };
    });
  }
  const learned = new Set(['h', 'j', 'k', 'l', 'e', 'f', 'G', 'gg', 'v', 'V', 'd', 'x', 'u', 'i', 'count', ':wq', 'c', '.']);
  function runFrames(player: string, states: S[], better = 'xxx') {
    const keys = parseKeys(player);
    const frames = framesOf(states);
    const b = parseKeys(better);
    return coach({
      level: l,
      learned,
      player: { keys, frames },
      better: { keys: b, frames: [...b, ''].map(() => frames[0]!) },
      bestLength: 3,
      bestProven: false,
      topic: new Set(), // no level topic to put first
    });
  }

  it('suggests an operator with a count instead of a line selection', () => {
    const r = runFrames('Vjjd', [['normal', 0, 0], ['visual line', 0, 0], ['visual line', 1, 0], ['visual line', 2, 0], ['normal', 0, 0, ['d', 'e']]]);
    expect(r.tip).toMatchObject({ kind: 'habit', habit: 'visualOp', suggestion: ['d', '2', 'j'], playerKeys: ['V', 'j', 'j', 'd'] });
    expect(enPages.coach.tip(r.tip)).toContain('`d2j` does the same in 3 keys');
  });

  it('says nothing for a selection with a letter that is not in the line', () => {
    const r = runFrames('vfzd', [['normal', 0, 0], ['visual', 0, 0], ['visual', 0, 0], ['visual', 0, 0], ['normal', 0, 0, ['ne two three', 'b', 'c', 'd', 'e']]]);
    expect(r.tip).not.toMatchObject({ habit: 'visualOp' });
  });

  it('does not offer . for the same change on two Visual selections', () => {
    const keys = 'vec1<Esc>jvec1<Esc>';
    const states: S[] = [...parseKeys(keys), ''].map((_, i) => [i === 2 || i === 8 ? 'visual' : 'normal', 0, 0]);
    expect(runFrames(keys, states, 'xxx').tip).not.toMatchObject({ habit: 'repeatChange' });
  });

  it('suggests dG for a selection to the last line', () => {
    const r = runFrames('VjjjjD', [['normal', 0, 0], ['visual line', 0, 0], ['visual line', 1, 0], ['visual line', 2, 0], ['visual line', 3, 0], ['visual line', 4, 0], ['normal', 0, 0, ['']]]);
    expect(r.tip).toMatchObject({ habit: 'visualOp', suggestion: ['d', 'G'] });
  });

  it('suggests d2e for a selection made with e', () => {
    const r = runFrames('veed', [['normal', 0, 0], ['visual', 0, 0], ['visual', 0, 2], ['visual', 0, 6], ['normal', 0, 0, [' three', 'b', 'c', 'd', 'e']]]);
    expect(r.tip).toMatchObject({ habit: 'visualOp', suggestion: ['d', '2', 'e'] });
  });

  it('does not offer d4e for v4ed when d would take the lines whole', () => {
    const r = runFrames('veeeed', [['normal', 0, 0], ['visual', 0, 0], ['visual', 0, 2], ['visual', 0, 6], ['visual', 0, 12], ['visual', 1, 0], ['normal', 0, 0, ['', 'c', 'd', 'e']]]);
    expect(r.tip).not.toMatchObject({ habit: 'visualOp' });
  });

  it('leaves charwise selections across lines, and levels that teach Visual mode, alone', () => {
    const across = runFrames('vjjd', [['normal', 0, 0], ['visual', 0, 0], ['visual', 1, 0], ['visual', 2, 0], ['normal', 0, 0, ['d', 'e']]]);
    expect(across.tip).not.toMatchObject({ habit: 'visualOp' });
    const teaching = runFrames('Vjjd', [['normal', 0, 0], ['visual line', 0, 0], ['visual line', 1, 0], ['visual line', 2, 0], ['normal', 0, 0, ['d', 'e']]], 'Vjd');
    expect(teaching.tip).not.toMatchObject({ habit: 'visualOp' });
  });

  it('spots :wq before the text matched', () => {
    const r = runFrames(':wq<CR>x:wq<CR>', [
      ['normal', 0, 0], ['prompt', 0, 0], ['prompt', 0, 0], ['prompt', 0, 0], ['normal', 0, 0, undefined, true],
      ['normal', 0, 0, ['ne two three']], ['prompt', 0, 0], ['prompt', 0, 0], ['prompt', 0, 0], ['normal', 0, 0, undefined, true],
    ]);
    expect(r.tip).toMatchObject({ kind: 'habit', habit: 'earlyWq', count: 1, playerKeys: parseKeys(':wq<CR>'), why: 'saveOnce' });
  });

  it('spots a change undone right after, but not Visual u or an undo that restores nothing', () => {
    const r = runFrames('xuu', [['normal', 0, 0], ['normal', 0, 0, ['ne two three']], ['normal', 0, 0, lines], ['normal', 0, 0, ['three']]], 'D');
    expect(r.tip).toMatchObject({ kind: 'habit', habit: 'undone', playerKeys: ['x', 'u'], why: 'undone' });
    expect(enPages.coach.tip(r.tip)).toContain('undid it');
    const visual = runFrames('xvu', [['normal', 0, 0], ['normal', 0, 0, ['ne two three']], ['visual', 0, 0], ['normal', 0, 0, lines]]);
    expect(visual.tip).not.toMatchObject({ habit: 'undone' });
    const other = runFrames('xu', [['normal', 0, 0], ['normal', 0, 0, ['ne two three']], ['normal', 0, 0, ['x']]]);
    expect(other.tip).not.toMatchObject({ habit: 'undone' });
  });

  describe('slips the player fixed (stage 67)', () => {
    it('says the way was as good as the recommended one, and what the rest went into', () => {
      const typo: Parameters<typeof runFrames>[1] = [
        ['normal', 0, 0], ['insert', 0, 0], ['insert', 0, 1, ['aone two three']], ['insert', 0, 2, ['aqone two three']], ['insert', 0, 1, ['aone two three']], ['normal', 0, 0, ['aone two three']],
      ];
      const r = runFrames('iaq<BS><Esc>', typo, 'ia<Esc>');
      expect(r.tip).toEqual({ kind: 'slips', player: 5, clean: 3, fixes: [{ key: '<BS>', count: 1 }] });
      expect(r.playerRange).toEqual({ from: 2, to: 4 });
      expect(enPages.coach.tip(r.tip)).toBe('Your way was as good as the recommended one: 3 keys. The other 2 went into slips you fixed yourself: Backspace.');
      expect(zhTW.coach.tip(r.tip)).toContain('Backspace');
    });

    it('counts changes taken back with u, over moves, and an Esc with nothing to do', () => {
      const r = runFrames('xl<Esc>uD', [['normal', 0, 0], ['normal', 0, 0, ['ne two three']], ['normal', 0, 1, ['ne two three']], ['normal', 0, 1, ['ne two three']], ['normal', 0, 0, lines], ['normal', 0, 0, ['']]], 'D');
      expect(r.tip).toMatchObject({ kind: 'slips', clean: 1, fixes: [{ key: '<Esc>', count: 1 }, { key: 'u', count: 1 }] });
    });

    it('keeps other tips when the way itself was longer', () => {
      const r = runFrames('xux', [['normal', 0, 0], ['normal', 0, 0, ['ne two three']], ['normal', 0, 0, lines], ['normal', 0, 0, ['ne two three']]], 'D');
      expect(r.tip.kind).not.toBe('slips');
    });
  });
});

describe('explainKeys skips typed text (stage 31)', () => {
  it('does not read a : command or Insert-mode text as commands', () => {
    expect(explainKeys(parseKeys(':s/True/False/<CR>'))).not.toBe('search');
    expect(explainKeys(parseKeys('A;<Esc>'))).not.toBe('repeatFind');
    expect(explainKeys(parseKeys('i3000<Esc>'))).not.toBe('count');
    expect(explainKeys(parseKeys('/fi<CR>'))).toBe('search');
    expect(explainKeys(parseKeys('3j'))).toBe('count');
    expect(explainKeys(parseKeys('f;;'))).toBe('repeatFind');
  });
});

// The advice must hold when typed: each case here once named keys that did something else.
describe('repeated keys are counted as whole commands', () => {
  it('does not count the j that belongs to 3j, or the l that belongs to fl', () => {
    const l = byId('file-edges');
    const r = run(l, 'k3jjjjgg', { topic: new Set() });
    // Four j in a row on the keyboard, but only three of them are steps.
    expect(JSON.stringify(r.tip)).not.toContain('"count":4');
    expect(run(wb, 'fllll' + 'jwwbbwbwbwb').tip).not.toMatchObject({ repeatKey: 'l', repeatCount: 5 });
  });
});

describe('a suggestion for a run of steps', () => {
  it('knows that j after $ goes to the line end', () => {
    // eeeee wraps to the middle of the next line. From a plain start je gets there; after $ it does not.
    const l: Level = { ...byId('counts'), kind: 'move', text: ['one two', 'a b c d e f'], start: { line: 0, ch: 0 }, goals: [{ line: 1, ch: 10 }], recommended: { keys: parseKeys('j$'), reason: { en: '' } } } as Level;
    const tip = (keys: string) => run(l, keys, { topic: new Set(['j']), learned: new Set(['j', 'e', '$']), better: path(l, ['j', 'e']) }).tip;
    expect(tip('$eeee')).not.toMatchObject({ kind: 'habit', suggestion: ['j', 'e', 'e'] });
    const t = tip('$eeeee');
    const typed = t.kind === 'habit' && t.suggestion ? simulate(l.text, l.start, ['$', ...t.suggestion]).at(-1)!.cursor : null;
    if (typed) expect(typed).toEqual(simulate(l.text, l.start, parseKeys('$eeeee')).at(-1)!.cursor);
  });

  it('never jumps over a target the run landed on', () => {
    // Targets on the way: j j (target 1) j j j j (target 2). 6j or G would miss the first one.
    const l: Level = { ...byId('counts'), kind: 'move', text: Array.from({ length: 9 }, () => 'abc'), start: { line: 0, ch: 0 }, goals: [{ line: 2, ch: 0 }, { line: 6, ch: 0 }], recommended: { keys: parseKeys('2j4j'), reason: { en: '' } } } as Level;
    const tip = run(l, 'jjjjjj', { topic: new Set(), learned: new Set(['h', 'j', 'k', 'l', 'count']) }).tip;
    expect(tip).toMatchObject({ kind: 'segment', goal: 2, repeatCount: 4, betterKeys: ['4', 'j'] });
    const only = run({ ...l, recommended: { ...l.recommended, keys: parseKeys('jj4j') } }, 'jjjjjj', { topic: new Set(), learned: new Set(['j', 'count']) }).tip;
    expect(JSON.stringify(only)).not.toContain('"6"');
  });
});

describe('a suggestion for a run of x', () => {
  /** x pressed n times at a place in one line of text, as the editor does it. */
  const pressX = (line: string, ch: number, n: number, learned: string[]) => {
    const frames: Frame[] = [{ text: [line], cursor: { line: 0, ch }, mode: 'normal' }];
    for (let i = 1; i <= n; i++) {
      const text = line.slice(0, ch) + line.slice(ch + i);
      frames.push({ text: [text], cursor: { line: 0, ch: Math.min(ch, Math.max(0, text.length - 1)) }, mode: 'normal' });
    }
    const l = byId('op-delete');
    const tip = coach({
      level: l,
      learned: new Set(['x', 'd', ...learned]),
      player: { keys: Array<Key>(n).fill('x'), frames },
      better: { keys: ['d', 'w'], frames: frames.slice(0, 3) },
      bestLength: 2,
      bestProven: true,
      topic: new Set(),
    }).tip;
    return tip.kind === 'habit' ? tip.suggestion?.join('') : undefined;
  };

  it('d% takes the closing bracket too', () => {
    expect(pressX('(ab) {', 0, 4, ['%'])).toBe('d%');
    expect(pressX('(ab) {', 0, 3, ['%'])).not.toBe('d%');
  });

  it('dw on the last word of the text takes its last letter too', () => {
    expect(pressX('a word', 2, 3, ['w'])).not.toBe('dw');
  });

  it('never suggests a motion that deletes the whole line', () => {
    expect(pressX('    total', 0, 4, ['_', 'G', '+'])).toBeUndefined();
    expect(pressX('    total', 0, 4, ['_', '^'])).toBe('d^');
  });
});
