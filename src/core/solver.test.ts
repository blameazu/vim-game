import { describe, expect, it } from 'vitest';
import { solveShortest } from './solver';
import { simulate, type Frame } from './motions';
import type { Pos } from './types';

function reached(text: string[], start: Pos, goals: Pos[], keys: string[]): number {
  let done = 0;
  simulate(text, start, keys).forEach((f: Frame, i) => {
    if (i > 0 && done < goals.length && f.cursor.line === goals[done]!.line && f.cursor.ch === goals[done]!.ch) done++;
  });
  return done;
}

describe('solveShortest', () => {
  it('finds the obvious path', () => {
    const s = solveShortest(['abcdef'], { line: 0, ch: 0 }, [{ line: 0, ch: 2 }], ['h', 'l']);
    expect(s?.keys).toEqual(['l', 'l']);
  });
  it('prefers $ when it is shorter', () => {
    const s = solveShortest(['a long line of text'], { line: 0, ch: 0 }, [{ line: 0, ch: 18 }], ['h', 'l', '$']);
    expect(s?.keys).toEqual(['$']);
  });
  it('uses the remembered column after $', () => {
    const text = ['short', 'a much longer line', 'tiny'];
    const s = solveShortest(text, { line: 0, ch: 0 }, [{ line: 0, ch: 4 }, { line: 1, ch: 17 }], ['h', 'j', 'k', 'l', '$']);
    expect(s?.length).toBe(2); // $ j
  });
  it('visits goals in order', () => {
    const goals = [{ line: 0, ch: 4 }, { line: 0, ch: 1 }];
    const s = solveShortest(['abcdef'], { line: 0, ch: 0 }, goals, ['h', 'l'])!;
    expect(s.length).toBe(7);
    expect(reached(['abcdef'], { line: 0, ch: 0 }, goals, s.keys)).toBe(2);
  });
  it('returns null when a goal cannot be reached', () => {
    expect(solveShortest(['abc', 'def'], { line: 0, ch: 0 }, [{ line: 1, ch: 0 }], ['h', 'l'])).toBeNull();
  });
  it('agrees with brute force on small cases', () => {
    const text = ['ab cd.', '', 'x yz'];
    const cmds = ['h', 'j', 'k', 'l', 'w', 'b', 'e', '0', '$'];
    const goal = { line: 2, ch: 3 };
    const s = solveShortest(text, { line: 0, ch: 1 }, [goal], cmds)!;
    // Brute force: no sequence shorter than s.length reaches the goal.
    const reaches = (len: number): boolean => {
      const rec = (keys: string[]): boolean => {
        if (keys.length === len) return reached(text, { line: 0, ch: 1 }, [goal], keys) === 1;
        return cmds.some((c) => rec([...keys, c]));
      };
      return rec([]);
    };
    expect(reaches(s.length)).toBe(true);
    for (let l = 0; l < s.length; l++) expect(reaches(l)).toBe(false);
  });
  it('uses counts, finds and ; when allowed', () => {
    const text = ['a,b,c,d,e,f,g,h,i'];
    const s = solveShortest(text, { line: 0, ch: 0 }, [{ line: 0, ch: 9 }, { line: 0, ch: 13 }], ['h', 'l', 'f', ';', 'count'])!;
    expect(s.proven).toBe(true);
    expect(reached(text, { line: 0, ch: 0 }, [{ line: 0, ch: 9 }, { line: 0, ch: 13 }], s.keys)).toBe(2);
    expect(s.length).toBeLessThanOrEqual(5);
  });
  it('is never proven when / is allowed', () => {
    const s = solveShortest(['abc def'], { line: 0, ch: 0 }, [{ line: 0, ch: 4 }], ['l', '/'], { searchPatterns: ['d'] })!;
    expect(s.proven).toBe(false);
  });
});


describe('counts on repeatable motions', () => {
  it('a count is the same as pressing the motion that many times (the solver relies on it)', async () => {
    const { REPEATABLE } = await import('./solver');
    const { applyMotion, initialCursor } = await import('./motions');
    const { KATA_TEXTS } = await import('../levels/kata');
    const { LONG_TEXTS } = await import('../levels/endlessTexts');
    for (const text of [...KATA_TEXTS, ...LONG_TEXTS, ['', 'a.b  c', '', '', '  x-y z', 'end']]) {
      text.forEach((line, l) => {
        for (let ch = 0; ch < Math.max(1, line.length); ch += 2) {
          for (const m of REPEATABLE) {
            let step = initialCursor({ line: l, ch });
            for (let k = 1; k <= 12; k++) {
              const before = step;
              step = applyMotion(text, step, { motion: m });
              // At the edge of the text the solver stops counting: there Vim does not move at all.
              if (/[{}]/.test(m) && step.line === before.line && step.ch === before.ch) break;
              const counted = applyMotion(text, initialCursor({ line: l, ch }), { motion: m, count: k });
              expect([counted.line, counted.ch], `${k}${m} from ${l},${ch} in ${text[0]}`).toEqual([step.line, step.ch]);
            }
          }
        }
      });
    }
  });
});
