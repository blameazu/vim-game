import { describe, expect, it } from 'vitest';
import { LEVELS } from '../levels';
import { cheatSheet, firstUnfinished, isPast, isUnlocked, learnedSoFar } from './progress';
import { findCommand } from './findCommand';
import { isNewcomer } from './newcomer';
import { mergeSaves } from './merge';
import { emptySave, migrate, type SaveData } from './storage';

const at = (id: string) => LEVELS.findIndex((l) => l.id === id);
const first = (ch: number) => LEVELS.findIndex((l) => l.chapter === ch);
const from = (chapter: number, time = '2026-12-20T00:00:00.000Z', best: string[] = []): SaveData => ({
  ...emptySave(),
  best: Object.fromEntries(best.map((id) => [id, { levelVersion: 1, stars: 3, keys: 1 }])),
  start: { chapter, at: time },
});

describe('starting further on', () => {
  it('has its chapters in order', () => {
    expect(LEVELS.every((l, i) => i === 0 || l.chapter >= LEVELS[i - 1]!.chapter)).toBe(true);
  });

  it('opens everything before the chapter and its first level, and nothing after', () => {
    const save = from(9);
    expect(LEVELS.map((_, i) => isUnlocked(LEVELS, i, save))).toEqual(LEVELS.map((_, i) => i <= first(9)));
    expect(firstUnfinished(LEVELS, save)).toBe(first(9));
    expect(isPast(LEVELS, LEVELS[first(9) - 1]!.id, save)).toBe(true);
    expect(isPast(LEVELS, LEVELS[first(9)]!.id, save)).toBe(false);
    expect(isNewcomer(save)).toBe(false);
  });

  it('counts the commands before it as known, but no level as finished', () => {
    const save = from(9);
    expect(learnedSoFar(LEVELS, save).has('ciw') || learnedSoFar(LEVELS, save).has('iw')).toBe(true);
    expect(learnedSoFar(LEVELS, save).has('W')).toBe(false);
    expect(cheatSheet(LEVELS, save).at(-1)!.chapter).toBe(8);
    expect(save.best).toEqual({});
  });

  it('goes on from there, and comes back for what was left out at the end', () => {
    expect(firstUnfinished(LEVELS, from(9, undefined, [LEVELS[first(9)]!.id]))).toBe(first(9) + 1);
    expect(firstUnfinished(LEVELS, from(9, undefined, LEVELS.slice(first(9)).map((l) => l.id)))).toBe(0);
  });

  it('chapter 0 is the normal way', () => {
    expect(isNewcomer(from(0))).toBe(true);
    expect(isUnlocked(LEVELS, 1, from(0))).toBe(false);
  });

  it('survives saving; the latest choice wins in a merge, and a reset drops older ones', () => {
    const save = from(9);
    expect(migrate(JSON.parse(JSON.stringify(save))).start).toEqual(save.start);
    expect(migrate({ ...save, start: { chapter: 'x', at: 1 } }).start).toBeUndefined();
    const later = from(3, '2026-12-21T00:00:00.000Z');
    expect(mergeSaves(save, later).start).toEqual(later.start);
    expect(mergeSaves(later, save).start).toEqual(later.start);
    expect(mergeSaves(save, emptySave()).start).toEqual(save.start);
    const reset = { ...emptySave(), reset: { at: '2026-12-20T12:00:00.000Z', by: '' } };
    expect(mergeSaves(save, reset).start).toBeUndefined();
    expect(mergeSaves(reset, later).start).toEqual(later.start);
  });
});

describe('finding a command', () => {
  const find = (q: string) => [...new Set(findCommand(LEVELS, q, (l, c) => `${c.description.en} ${l.title.en}`).map((f) => f.command.keys))];

  it.each([
    ['dd', ['dd']],
    ['Y', ['Y']],
    ['ctrl-r', ['<C-r>']],
    ['Ctrl+V', ['<C-v>']],
    ['^a', ['<C-a>']],
    [':sort', [':sort']],
    ['ciw', ['c', 'iw']],
    ['dap', ['d', 'ap']],
    ['3w', ['1-9', 'w']],
    ['', []],
    ['zz', []],
  ])('%s', (q, keys) => {
    expect(find(q).sort()).toEqual([...keys].sort());
  });

  it('finds words, and never throws on half a command', () => {
    expect(find('paste')).toContain('p');
    expect(find('clipboard')).toContain('"+');
    for (const q of ['<', '"', ':', '<C-', '/', '\\', '<CR>', 'q', '貼']) expect(() => find(q)).not.toThrow();
  });

  it('finds every command by its own name', () => {
    expect(at(LEVELS[0]!.id)).toBe(0);
    for (const l of LEVELS) for (const c of l.newCommands) for (const k of c.keys.split(' ')) expect(find(k), k).toContain(c.keys);
  });
});
