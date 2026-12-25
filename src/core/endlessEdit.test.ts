import { describe, expect, it } from 'vitest';
import { EDIT_ALLOWED, EDIT_LADDER, EDIT_START, commentMark, editAllowed, hasBigCount, makeEditRound, makeTwoPlaceRound, ONE_LINE_EDITS, renamed, routeAllowed } from './endlessEdit';
import { editLearned } from './endlessData';
import { MORE_TEXTS } from '../levels/endlessTexts';
import { LADDER, MIN_SAMPLES, TARGET_MS_PER_KEY_EDIT, addRound, emptyEndless, openEdits, parseEndless, pickFocus, type Round } from './endless';
import { splitCommands } from './commands';
import { gateAccepts } from './verify';
import type { EditLevel } from './types';
import { solveShortest, solveToFinish } from './solver';
import { KATA_TEXTS, rng } from '../levels/kata';

describe('edit rounds', () => {
  // One test per move, sharing the random numbers: together they take longer than a worker may stay silent.
  const forms = rng(7);
  it.each(EDIT_LADDER)('%s makes rounds: spoiled text, a different target, and a path the gate accepts', (focus) => {
    const motions = LADDER.slice(0, 12);
    let made = 0;
    for (let i = 0; i < 15; i++) {
      const rd = makeEditRound(KATA_TEXTS, focus, EDIT_LADDER, motions, forms);
      if (!rd) continue;
      made++;
      expect(rd.skill).toBe(focus);
      expect(rd.text).not.toEqual(rd.target);
      const level = { kind: 'edit', allowed: editAllowed(EDIT_LADDER, motions) } as unknown as EditLevel;
      expect(gateAccepts(level, rd.best), `${focus}: ${rd.best.join(' ')}`).toBeNull();
      // The motion part is the shortest way to where the edit starts.
      const motion = rd.best.length - rd.edit.length;
      expect(splitCommands(rd.best.slice(motion)).length, rd.best.join(' ')).toBeGreaterThan(0);
      // A change in several places may start right where the cursor is (stage 87).
      if (motion > 0) expect(solveShortest(rd.text, rd.start, [rd.at], routeAllowed(EDIT_LADDER, motions))!.length, `${focus} ${rd.best.join(' ')} at ${JSON.stringify(rd.at)}`).toBe(motion);
    }
    // A player can pin any of these: none may turn into another move.
    expect(made, focus).toBe(15);
  });

  const ways = rng(4);
  it.each(EDIT_LADDER)('the way to %s never needs a big count; the number a <C-a> adds may be big', (focus) => {
    for (let i = 0; i < 6; i++) {
      const rd = makeEditRound(KATA_TEXTS, focus, EDIT_LADDER, LADDER, ways);
      if (rd) expect(hasBigCount(rd.best.slice(0, rd.best.length - rd.edit.length)), rd.best.join('')).toBe(false);
    }
  });

  it('the edit allows only what the open moves need, plus i, a and u', () => {
    expect(editAllowed(['x', 'dd', 'r'], ['h', 'j'])).toEqual(['h', 'j', 'x', 'dd', 'r', 'i', 'a', 'u']);
    for (const s of EDIT_LADDER) expect(EDIT_ALLOWED[s].length).toBeGreaterThan(0);
  });

  it('the way to the edit uses open moves only, not the searches an edit brought along: trying those took a second a round', () => {
    const only = LADDER.filter((m) => !['/', 'n', '*'].includes(m));
    for (const s of ['/', 'n', '*']) expect(editAllowed(EDIT_LADDER, only)).toContain(s);
    for (const s of ['/', 'n', '*']) expect(routeAllowed(EDIT_LADDER, only)).not.toContain(s);
    expect(routeAllowed(EDIT_LADDER, [...only, '*'])).toContain('*');
  });

  it('solveToFinish picks the cheapest place to finish', () => {
    // From the start of "aaa bbb ccc", finishing costs 5 on "a"s, 1 on the "c" of ccc's start.
    const s = solveToFinish(['aaa bbb ccc'], { line: 0, ch: 0 }, (p) => (p.ch === 8 ? 1 : p.ch < 3 ? 5 : null), ['w', 'l'])!;
    expect(s.keys).toEqual(['w', 'w']);
    expect(s.total).toBe(3);
    expect(s.at).toEqual({ line: 0, ch: 8 });
  });

  it('old saves get the first edit moves open; mastering them opens the next edit', () => {
    expect(openEdits(parseEndless(JSON.stringify({ ...emptyEndless(), editOpen: undefined })))).toEqual(EDIT_LADDER.slice(0, EDIT_START));
    let d = emptyEndless();
    const round = (skill: string): Round => ({ text: ['a'], start: { line: 0, ch: 0 }, goal: { line: 0, ch: 0 }, target: ['b'], best: ['x', 'x'], uses: [skill], focus: skill });
    let opened: string | null = null;
    for (const skill of EDIT_LADDER.slice(0, EDIT_START))
      for (let i = 0; i < MIN_SAMPLES; i++) ({ data: d, opened } = addRound(d, round(skill), { used: 2, ms: 2 * TARGET_MS_PER_KEY_EDIT - 100 }, 'd'));
    expect(opened).toBe(EDIT_LADDER[EDIT_START]);
    expect(d.open).toBe(emptyEndless().open);
    expect(pickFocus(d, () => 0.5, 'edit')).toBe(EDIT_LADDER[EDIT_START]);
  });

  it('an edit the main path has not taught yet waits until it has (stage 87)', () => {
    const at = EDIT_LADDER.indexOf('.');
    const round = (skill: string): Round => ({ text: ['a'], start: { line: 0, ch: 0 }, goal: { line: 0, ch: 0 }, target: ['b'], best: ['x', 'x'], uses: [skill], focus: skill });
    const master = (d: ReturnType<typeof emptyEndless>, learned?: ReadonlySet<string>) => {
      let opened: string | null = null;
      for (const skill of openEdits(d)) for (let i = 0; i < MIN_SAMPLES; i++) ({ data: d, opened } = addRound(d, round(skill), { used: 2, ms: 2 * TARGET_MS_PER_KEY_EDIT - 100 }, 'd', learned));
      return { d, opened };
    };
    const before = { ...emptyEndless(), editOpen: at };
    // Not taught: it stays shut however well the open edits go.
    expect(master(before, new Set(['x'])).d.editOpen).toBe(at);
    // Taught, or not known: it opens.
    expect(master(before, new Set(['.'])).opened).toBe('.');
    expect(master(before).opened).toBe('.');
    // Nothing learned on the path at all: someone who came straight here and masters the edits is not held (stage 131).
    expect(master(before, new Set()).opened).toBe('.');
    // n with . needs both; cgn needs gn.
    expect(master({ ...before, editOpen: at + 1 }, new Set(['.'])).d.editOpen).toBe(at + 1);
    expect(master({ ...before, editOpen: at + 1 }, new Set(['.', 'n'])).opened).toBe('n.');
    expect(master({ ...before, editOpen: at + 3 }, new Set(['.', 'n', 'q', '@'])).d.editOpen).toBe(at + 3);
  });

  it('a change in several places: fixing it one by one by hand takes clearly more keys (stage 87)', () => {
    const r = rng(11);
    for (const focus of ['.', 'n.', 'q', 'cgn'] as const)
      for (let i = 0; i < 8; i++) {
        const rd = makeEditRound(KATA_TEXTS, focus, EDIT_LADDER, LADDER, r)!;
        // Places changed: each . repeats one; a macro changes every line of its list.
        const places = focus === 'q' ? rd.text.length : 1 + rd.edit.filter((k) => k === '.').length;
        expect(places, rd.text.join('|')).toBeGreaterThanOrEqual(3);
        expect(rd.text.filter((l, j) => l !== rd.target[j]).length).toBeGreaterThanOrEqual(focus === '.' || focus === 'q' ? 3 : 2);
        // By hand, each place needs the whole change again plus at least one key to get there.
        const right = rd.target.join(' ').split(/\W+/).find((w) => !rd.text.join(' ').split(/\W+/).includes(w)) ?? '';
        const one = focus === '.' ? 3 : focus === 'q' ? 8 : 3 + right.length;
        expect(rd.edit.length, `${focus}: ${rd.edit.join(' ')}`).toBeLessThanOrEqual(0.75 * places * (one + 1));
      }
  });

  it('rounds ask first for the moves the main path has taught, a new player\'s in the ladder\'s order (stage 90)', () => {
    const d = emptyEndless();
    // Nothing played yet: h first, not the last opened.
    expect(pickFocus(d, () => 0.5, 'move')).toBe(LADDER[0]);
    // Early on the path, w and b are open but not taught: never asked for.
    const early = new Set(['h', 'j', 'k', 'l']);
    let played = d;
    const seen = new Set<string>();
    for (let i = 0; i < 60; i++) {
      const c = pickFocus(played, Math.random, 'move', 'd', undefined, early);
      seen.add(c);
      played = addRound(played, { text: ['a'], start: { line: 0, ch: 0 }, goal: { line: 0, ch: 0 }, best: [c], uses: [c], focus: c }, { used: 1, ms: 500 }, 'd', early).data;
    }
    expect([...seen].sort()).toEqual(['h', 'j', 'k', 'l']);
    // Nothing taught at all: every open move.
    expect(pickFocus(d, () => 0.99, 'move', 'd', undefined, new Set())).toBe(LADDER[0]);
    // Edit rounds: x is taught, dd and r are not.
    expect(pickFocus(emptyEndless(), () => 0.5, 'edit', 'd', undefined, new Set(['x']))).toBe('x');
  });

  it('rounds read like real editing (stage 101): a lost line comes back, a comment uses its language\'s mark', () => {
    const r = rng(12);
    const all = [...KATA_TEXTS, ...MORE_TEXTS];
    for (let i = 0; i < 30; i++) {
      for (const focus of ['o', 'O'] as const) {
        const rd = makeEditRound(all, focus, EDIT_LADDER, LADDER, r)!;
        // The target is one of the texts, and the round is that text with one of its own lines gone.
        expect(all.some((t) => t.join('\n') === rd.target.join('\n'))).toBe(true);
        expect(rd.text.length).toBe(rd.target.length - 1);
      }
      const rd = makeEditRound(all, 'I', EDIT_LADDER, LADDER, r)!;
      const mark = commentMark(rd.text)!;
      expect(mark).not.toBeNull();
      const changed = rd.target.find((l, j) => l !== rd.text[j])!;
      expect(changed.trimStart().startsWith(mark), changed).toBe(true);
      expect(changed.trim()).not.toMatch(/^\S+\s*[\]})]+[;,]?$/);
    }
    // Every text with code has its mark; prose has none.
    expect(commentMark(['def area(w, h):'])).toBe('# ');
    expect(commentMark(['The quick brown fox'])).toBeNull();
    expect(all.filter((t) => commentMark(t)).length).toBeGreaterThanOrEqual(30);
  });
});

describe('a wrong name in several places', () => {
  it('gives the places of the wrong name in the changed text, also twice on one line', () => {
    let twice = 0;
    for (let seed = 1; seed <= 400; seed++) {
      const r = renamed(rng(seed));
      if (!r) continue;
      for (const a of r.at) expect(r.text[a.line]!.slice(a.ch, a.ch + r.wrong.length)).toBe(r.wrong);
      if (r.wrong.length !== r.right.length && new Set(r.at.map((a) => a.line)).size < r.at.length) twice++;
    }
    expect(twice).toBeGreaterThan(0);
  });
});

describe('two fixes in one round (stage 116)', () => {
  it('changes two different lines with one-line edits, practices both, and ends with the focus fix', () => {
    const random = rng(116);
    let made = 0;
    for (const focus of ONE_LINE_EDITS) {
      for (let i = 0; i < 3; i++) {
        const r = makeTwoPlaceRound(KATA_TEXTS, focus, EDIT_LADDER, LADDER, random);
        if (!r) continue;
        made++;
        const changed = r.text.flatMap((l, j) => (l !== r.target[j] ? [j] : []));
        expect(changed, focus).toHaveLength(2);
        expect(r.text).toHaveLength(r.target.length);
        expect(r.also && ONE_LINE_EDITS.has(r.also) && r.also !== focus, focus).toBe(true);
        expect(r.skill).toBe(focus);
        expect(r.best.slice(-r.edit.length)).toEqual(r.edit);
        expect(hasBigCount(r.best), r.best.join(' ')).toBe(false);
      }
    }
    expect(made).toBeGreaterThan(ONE_LINE_EDITS.size * 2);
  });

  it('is not made for edits that add lines, bring their own texts, or without 0', () => {
    const random = rng(3);
    for (const focus of ['o', 'dd', 'J', '.', 'cgn', 'q', '<C-v>'] as const) expect(makeTwoPlaceRound(KATA_TEXTS, focus, EDIT_LADDER, LADDER, random), focus).toBeNull();
    expect(makeTwoPlaceRound(KATA_TEXTS, 'x', EDIT_LADDER, LADDER.filter((m) => m !== '0'), random)).toBeNull();
    expect(makeTwoPlaceRound(KATA_TEXTS, 'x', ['x', 'o'], LADDER, random)).toBeNull();
  });
});

describe('everyday edits (stage 120)', () => {
  it('open only after the path has taught what they need', () => {
    expect(editLearned('yyp', new Set(['yy']))).toBe(false);
    expect(editLearned('yyp', new Set(['yy', 'p']))).toBe(true);
    expect(editLearned('ddp', new Set(['dd', 'x']))).toBe(false);
    expect(editLearned('da"', new Set(['d', 'i"']))).toBe(false);
    expect(editLearned('S', new Set(['S', 'cc']))).toBe(true);
  });

  it('swapped lines at the end are fixed from the last line without k', () => {
    const random = rng(4);
    for (let i = 0; i < 40; i++) {
      const r = makeEditRound([['one line', 'two line', 'three line']], 'ddp', EDIT_LADDER, LADDER, random)!;
      const swapped = r.text.findIndex((l, j) => l !== r.target[j]);
      if (r.at.line === r.text.length - 1) expect(r.edit).toEqual(['d', 'd', 'P']);
      else if (r.at.line === swapped + 1) expect(r.edit).toEqual(['d', 'd', 'k', 'P']);
      else expect(r.edit).toEqual(['d', 'd', 'p']);
    }
  });

  it('a quoted note holds two words, so dW from its first quote is not shorter than da"', () => {
    const random = rng(8);
    for (let i = 0; i < 20; i++) {
      const r = makeEditRound(KATA_TEXTS, 'da"', EDIT_LADDER, LADDER, random)!;
      const added = r.text.find((l, j) => l !== r.target[j])!;
      expect(added).toMatch(/"[a-z]+ [a-z]+" /);
    }
  });
});

describe('a whole paragraph (stage 148)', () => {
  it('opens only after the path has taught ap', () => {
    expect(editLearned('dap', new Set(['d', 'ip']))).toBe(false);
    expect(editLearned('dap', new Set(['d', 'ap']))).toBe(true);
  });

  it('adds two or three lines with one empty line, and dap from any of them gives the text back', () => {
    const random = rng(148);
    const places = new Set<string>();
    for (let i = 0; i < 60; i++) {
      const r = makeEditRound(KATA_TEXTS, 'dap', EDIT_LADDER, LADDER, random)!;
      expect(r.text.length - r.target.length).toBeGreaterThanOrEqual(3);
      expect(r.text.length - r.target.length).toBeLessThanOrEqual(4);
      expect(r.edit).toEqual(['d', 'a', 'p']);
      // The added lines and their empty line, at the top, in the middle or at the end.
      const top = r.text.findIndex((l, j) => l !== r.target[j]);
      places.add(top === 0 ? 'top' : top === r.target.length ? 'end' : 'middle');
      expect(r.text[r.at.line]!.trim()).not.toBe('');
    }
    expect(places).toEqual(new Set(['top', 'middle', 'end']));
  });
});

