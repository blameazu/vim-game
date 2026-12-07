import { describe, expect, it } from 'vitest';
import { solveShortest } from './solver';
import { simulate } from './motions';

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
    expect(simulate(['abcdef'], { line: 0, ch: 0 }, goals, s.keys).at(-1)!.goalsDone).toBe(2);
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
        if (keys.length === len) return simulate(text, { line: 0, ch: 1 }, [goal], keys).at(-1)!.goalsDone === 1;
        return cmds.some((c) => rec([...keys, c]));
      };
      return rec([]);
    };
    expect(reaches(s.length)).toBe(true);
    for (let l = 0; l < s.length; l++) expect(reaches(l)).toBe(false);
  });
});
