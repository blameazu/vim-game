import { describe, expect, it } from 'vitest';
import { EDIT_ALLOWED, EDIT_LADDER, EDIT_START, editAllowed, hasBigCount, makeEditRound } from './endlessEdit';
import { LADDER, MIN_SAMPLES, TARGET_MS_PER_KEY_EDIT, addRound, emptyEndless, openEdits, parseEndless, pickFocus, type Round } from './endless';
import { splitCommands } from './commands';
import { gateAccepts } from './verify';
import type { EditLevel } from './types';
import { solveShortest, solveToFinish } from './solver';
import { KATA_TEXTS, rng } from '../levels/kata';

describe('edit rounds', () => {
  it('every edit move makes rounds: spoiled text, a different target, and a path the gate accepts', () => {
    const r = rng(7);
    const motions = LADDER.slice(0, 12);
    for (const focus of EDIT_LADDER) {
      let made = 0;
      for (let i = 0; i < 15; i++) {
        const rd = makeEditRound(KATA_TEXTS, focus, EDIT_LADDER, motions, r);
        if (!rd) continue;
        made++;
        expect(rd.skill).toBe(focus);
        expect(rd.text).not.toEqual(rd.target);
        const level = { kind: 'edit', allowed: editAllowed(EDIT_LADDER, motions) } as unknown as EditLevel;
        expect(gateAccepts(level, rd.best), `${focus}: ${rd.best.join(' ')}`).toBeNull();
        // The motion part is the shortest way to where the edit starts.
        const motion = rd.best.length - rd.edit.length;
        expect(splitCommands(rd.best.slice(motion)).length, rd.best.join(' ')).toBeGreaterThan(0);
        expect(solveShortest(rd.text, rd.start, [rd.at], editAllowed(EDIT_LADDER, motions))!.length, `${focus} ${rd.best.join(" ")} at ${JSON.stringify(rd.at)}`).toBe(motion);
      }
      // A player can pin any of these: none may turn into another move.
      expect(made, focus).toBe(15);
    }
  });

  it('the way to the edit never needs a big count; the number a <C-a> adds may be big', () => {
    const r = rng(4);
    for (const focus of EDIT_LADDER)
      for (let i = 0; i < 6; i++) {
        const rd = makeEditRound(KATA_TEXTS, focus, EDIT_LADDER, LADDER, r);
        if (rd) expect(hasBigCount(rd.best.slice(0, rd.best.length - rd.edit.length)), rd.best.join('')).toBe(false);
      }
  });

  it('the edit allows only what the open moves need, plus i, a and u', () => {
    expect(editAllowed(['x', 'dd', 'r'], ['h', 'j'])).toEqual(['h', 'j', 'x', 'dd', 'r', 'i', 'a', 'u']);
    for (const s of EDIT_LADDER) expect(EDIT_ALLOWED[s].length).toBeGreaterThan(0);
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
});
