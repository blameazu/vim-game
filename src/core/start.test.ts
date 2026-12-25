import { describe, expect, it } from 'vitest';
import { LEVELS } from '../levels';
import { bestStars, cheatSheet, firstUnfinished, isPast, isUnlocked, learnedSoFar } from './progress';
import { allPlayed, isOptional, pathDone } from './optional';
import { ACHIEVEMENTS } from './achievements';
import { chapterJustDone } from './newcomer';
import { learnedLastTime } from './way';
import type { PlayRecord } from './types';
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

  it('is done when everything from there on is, but the whole path only when it was played', () => {
    const last = LEVELS.at(-1)!;
    const rest = LEVELS.slice(first(29)).map((l) => l.id);
    const almost = from(29, undefined, rest.slice(0, -1));
    expect(pathDone(LEVELS, almost)).toBe(false);
    expect(chapterJustDone(LEVELS, last, almost)).toMatchObject({ pathDone: true, startedAt: 29 });
    const save = from(29, undefined, rest);
    expect(pathDone(LEVELS, save)).toBe(true);
    expect(allPlayed(LEVELS, save)).toBe(false);
    expect(ACHIEVEMENTS.find((a) => a.id === 'editor')!.check({ save, main: LEVELS, tasks: [] } as never)).toBe(false);
    // Back to the normal order: the first level is next again.
    expect(pathDone(LEVELS, { ...save, start: { chapter: 0, at: '2026-12-21T00:00:00.000Z' } })).toBe(false);
    const all = from(29, undefined, LEVELS.map((l) => l.id));
    delete all.best[last.id];
    expect(chapterJustDone(LEVELS, last, all)!.startedAt).toBeUndefined();
  });

  it('does not call a command new that was taught before the start', () => {
    const save = from(23, undefined, ['again-count-dot']);
    save.records = [{ levelId: 'again-count-dot', completed: true, startedAt: '2026-12-20T10:00:00.000Z', keys: [], totalKeys: 1 } as unknown as PlayRecord];
    expect(learnedLastTime(LEVELS, save, '2026-12-21')).toEqual([]);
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

describe('levels added or changed behind a player', () => {
  const stops = LEVELS.filter((l) => l.stop);
  /** Everything up to `id` finished, as it was before the stops were added. */
  const before = (id: string, start?: number): SaveData => {
    const old = LEVELS.slice(0, at(id) + 1).filter((l) => !l.stop && (start === undefined || l.chapter >= start));
    return { ...emptySave(), best: Object.fromEntries(old.map((l) => [l.id, { levelVersion: 1, stars: 3, keys: 9 }])), ...(start === undefined ? {} : { start: { chapter: start, at: '2026-12-20T00:00:00.000Z' } }) };
  };

  it('never pulls a player back, wherever they were, and never closes the level they had open', () => {
    for (const start of [undefined, 26]) {
      const old = LEVELS.filter((l) => !l.stop && l.chapter >= (start ?? 0));
      old.slice(0, -1).forEach((l, i) => {
        const save = before(l.id, start);
        const next = firstUnfinished(LEVELS, save);
        // An optional chapter is only next for whoever is in one already.
        const ahead = LEVELS.findIndex((x, k) => k > at(l.id) && (!isOptional(x) || isOptional(l)));
        expect(next, l.id).toBe(ahead);
        expect(isUnlocked(LEVELS, at(old[i + 1]!.id), save), old[i + 1]!.id).toBe(true);
      });
    }
  });

  it('passes by stops only: a level that was moved is still played, as later ones may need it', () => {
    /** The levels of chapters 24 and 28 as they stood before stage 89 moved some. */
    const moved = [
      ['ctrl-redo', 'ctrl-redo-fetch', 'ctrl-half-screen', 'ctrl-number', 'ctrl-number-list', 'ctrl-block', 'ctrl-block-insert', 'ctrl-block-append', 'ctrl-challenge'],
      ['replace-ask', 'replace-rest', 'select-replace', 'select-sort', 'replace-challenge'],
    ];
    for (const old of moved) {
      const first = Math.min(...old.map(at));
      for (let done = 0; done < old.length; done++) {
        const save = before(LEVELS[first - 1]!.id);
        for (const id of old.slice(0, done)) save.best[id] = { levelVersion: 1, stars: 3, keys: 9 };
        const next = firstUnfinished(LEVELS, save);
        const left = LEVELS.slice(0, next).filter((l) => !l.stop && !save.best[l.id]);
        expect(left.map((l) => l.id), `${done} done of ${old[0]}`).toEqual([]);
        expect(isUnlocked(LEVELS, next, save), LEVELS[next]!.id).toBe(true);
      }
    }
  });

  it('offers what was passed by once everything ahead is finished, and it is open all the time', () => {
    const all = before(LEVELS.at(-1)!.id);
    expect(LEVELS[firstUnfinished(LEVELS, all)]).toBe(stops[0]);
    for (const s of stops) expect(isUnlocked(LEVELS, at(s.id), all)).toBe(true);
  });

  it('a long part left out is still the next one', () => {
    const save = before('stop-log');
    for (const l of LEVELS.slice(40, 43)) delete save.best[l.id];
    expect(firstUnfinished(LEVELS, save)).toBe(40);
  });

  it('stars from an older version still count', () => {
    const level = LEVELS.find((l) => l.version > 1)!;
    expect(bestStars(level, { ...emptySave(), best: { [level.id]: { levelVersion: 1, stars: 3, keys: 9 } } })).toBe(3);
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

  it('finds when a command is useful, after what the others do', () => {
    const uses: Record<string, string> = { X: 'when you want to paste over a typo' };
    const found = findCommand(LEVELS, 'paste', (_, c) => c.description.en, (c) => uses[c.keys] ?? '').map((f) => f.command.keys);
    expect(found).toContain('p');
    expect(found.at(-1)).toBe('X');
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
