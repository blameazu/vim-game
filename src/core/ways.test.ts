import { describe, expect, it } from 'vitest';
import { TASKS } from '../levels';
import { foldTarget } from './diff';
import { parseKeys } from './keys';
import { parOf } from './scoring';
import { wayTaken } from './ways';

const task = (id: string) => TASKS.find((t) => t.id === id)!;

describe('other sensible ways', () => {
  it('counts 3 stars by the longest of them', () => {
    expect(parOf(task('task-rename-all'))).toBe(16);
    expect(parOf(task('task-json'))).toBe(task('task-json').recommended.keys.length);
  });

  it('knows a way with other moves and a slip, and leaves the recommended one and an own one alone', () => {
    const level = task('task-rename-all');
    expect(wayTaken(level, parseKeys('jkk:%s/tmp/users/g<CR>'))?.name.en).toBe('Replace in the whole file');
    expect(wayTaken(level, level.recommended.keys)).toBeNull();
    expect(wayTaken(level, parseKeys('xxxiusers<Esc>jxxxiusers<Esc>'))).toBeNull();
  });
});

describe('foldTarget', () => {
  it('keeps one line around a change and counts what stays and what goes', () => {
    const from = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'];
    expect(foldTarget(from, ['a', 'b', 'c', 'D', 'e', 'f', 'g', 'h', 'i', 'j'])).toEqual([
      { kind: 'same', count: 2 },
      { kind: 'line', index: 2 },
      { kind: 'line', index: 3 },
      { kind: 'line', index: 4 },
      { kind: 'same', count: 5 },
    ]);
    expect(foldTarget(from, ['a', 'b', 'c', 'd', 'g', 'h', 'i', 'j'])).toEqual([
      { kind: 'same', count: 3 },
      { kind: 'line', index: 3 },
      { kind: 'gone', count: 2 },
      { kind: 'line', index: 4 },
      { kind: 'same', count: 3 },
    ]);
    expect(foldTarget(from, from.slice(0, 9)).at(-1)).toEqual({ kind: 'gone', count: 1 });
  });

  it('shows every line of the long tasks that is new, and counts every line once', () => {
    for (const l of TASKS.filter((t) => t.scroll)) {
      const rows = foldTarget(l.text, l.target);
      const shown = rows.flatMap((r) => (r.kind === 'line' ? [l.target[r.index]!] : []));
      expect(shown.length + rows.reduce((n, r) => n + (r.kind === 'same' ? r.count : 0), 0), l.id).toBe(l.target.length);
      for (const line of l.target) if (!l.text.includes(line)) expect(shown, l.id).toContain(line);
    }
  });
});
