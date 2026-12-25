import { describe, expect, it } from 'vitest';
import { LEVELS, TASKS } from '../levels';
import { nextLevel } from '../levels/outline';
import { FRESH } from '../levels/fresh';
import { ACHIEVEMENTS } from './achievements';
import { splitCommands } from './commands';
import { chapterJustDone } from './newcomer';
import { OPTIONAL_CHAPTERS, isOptional, pathDone } from './optional';
import { coachCommands, firstUnfinished, isUnlocked, learnedSoFar } from './progress';
import { emptySave, type SaveData } from './storage';
import type { Level } from './types';

const done = (levels: readonly Level[], stars = 3): SaveData => ({
  ...emptySave(),
  best: Object.fromEntries(levels.map((l) => [l.id, { keys: l.recommended.keys.length, stars, levelVersion: l.version }])) as SaveData['best'],
});
const at = (id: string) => LEVELS.findIndex((l) => l.id === id);
const lastOf = (chapter: number) => LEVELS.filter((l) => l.chapter === chapter).at(-1)!;
const firstOf = (chapter: number) => LEVELS.find((l) => l.chapter === chapter)!;
const without = LEVELS.filter((l) => !isOptional(l));
const only = new Set(LEVELS.filter(isOptional).flatMap((l) => l.newCommands.flatMap((c) => c.keys.split(' '))));
const achieved = (save: SaveData) => ACHIEVEMENTS.filter((a) => a.check({ save, main: LEVELS, tasks: TASKS, levelById: (id) => LEVELS.find((l) => l.id === id) })).map((a) => a.id);

describe('optional chapters', () => {
  it('teach nothing that a recommended path outside them needs', () => {
    const outside = [...without, ...FRESH.filter((l) => !isOptional(l)), ...TASKS.filter((l) => !OPTIONAL_CHAPTERS.has(LEVELS.find((x) => x.id === l.unlockAfter)!.chapter))];
    for (const l of outside) {
      const paths = [l.recommended.keys, ...((l.kind === 'edit' && l.ways) || []).map((w) => w.keys)];
      for (const keys of paths) expect(splitCommands(keys).flatMap((c) => c.parts).filter((p) => only.has(p)), l.id).toEqual([]);
    }
  });

  it('open and close nothing: after chapter 20 both they and chapter 23 are open, and the way goes on there', () => {
    const save = done(LEVELS.slice(0, at(lastOf(20).id) + 1));
    for (const ch of [21, 22, 23]) expect(isUnlocked(LEVELS, at(firstOf(ch).id), save), `chapter ${ch}`).toBe(true);
    expect(isUnlocked(LEVELS, at(firstOf(23).id) + 1, save)).toBe(false);
    expect(LEVELS[firstUnfinished(LEVELS, save)]).toBe(firstOf(23));
    expect(nextLevel(lastOf(20).id)?.id).toBe(firstOf(23).id);
    const before = done(LEVELS.slice(0, at(lastOf(20).id)));
    expect(chapterJustDone(LEVELS, lastOf(20), before)).toMatchObject({ next: { chapter: 23 }, optional: [21, 22] });
    // The button beside that panel opens the first level of the chapter the panel names.
    for (const l of LEVELS) {
      const next = chapterJustDone(LEVELS, l, done(LEVELS.slice(0, at(l.id))))?.next;
      if (next) expect(nextLevel(l.id)?.chapter, l.id).toBe(next.chapter);
    }
    expect(isUnlocked(LEVELS, at(firstOf(23).id), before)).toBe(false);
  });

  it('go on for a player who is in one', () => {
    const save = done(LEVELS.slice(0, at(firstOf(21).id) + 1));
    expect(firstUnfinished(LEVELS, save)).toBe(at(firstOf(21).id) + 1);
    expect(nextLevel(firstOf(21).id)?.id).toBe(LEVELS[at(firstOf(21).id) + 1]!.id);
    expect(nextLevel(lastOf(21).id)?.id).toBe(firstOf(22).id);
    expect(nextLevel(lastOf(22).id)?.id).toBe(firstOf(23).id);
    // Back on the path, what was left out does not call.
    expect(LEVELS[firstUnfinished(LEVELS, { ...save, best: { ...save.best, ...done([firstOf(23)]).best } })]).toBe(LEVELS[at(firstOf(23).id) + 1]);
  });

  it('are where the way goes on for a player who chose to start in one, and what comes after them is open', () => {
    for (const chapter of OPTIONAL_CHAPTERS) {
      const save = { ...emptySave(), start: { chapter, at: '2026-12-01T00:00:00Z' } };
      expect(LEVELS[firstUnfinished(LEVELS, save)], `chapter ${chapter}`).toBe(firstOf(chapter));
      expect(isUnlocked(LEVELS, at(firstOf(23).id), save), `chapter ${chapter}`).toBe(true);
    }
  });

  it('are not needed for the end of the path or its achievements', () => {
    const save = done(without);
    expect(pathDone(LEVELS, save)).toBe(true);
    expect(achieved(save)).toEqual(expect.arrayContaining(['ctrl-hand', 'editor']));
    expect(LEVELS[firstUnfinished(LEVELS, save)]).toBe(firstOf(21));
    expect(pathDone(LEVELS, done(without.slice(0, -1)))).toBe(false);
  });

  it('keep the coach from naming a command the player left out, and only that one', () => {
    const skipped = done(without);
    const all = done(LEVELS);
    expect([...only].filter((c) => learnedSoFar(LEVELS, skipped).has(c))).toEqual([]);
    expect(learnedSoFar(LEVELS, all).has('Y')).toBe(true);
    expect([...learnedSoFar(LEVELS, all)].filter((c) => !learnedSoFar(LEVELS, skipped).has(c)).every((c) => only.has(c))).toBe(true);
    const fill = at('select-fill');
    expect(coachCommands(LEVELS, fill, skipped).has('Y')).toBe(false);
    expect(coachCommands(LEVELS, fill, all).has('Y')).toBe(true);
    // In a level of the chapter itself its command counts.
    expect(coachCommands(LEVELS, at('tool-y'), done(LEVELS.slice(0, at('tool-y')))).has('Y')).toBe(true);
    // Whoever started further on said that they know what comes before.
    expect(learnedSoFar(LEVELS, { ...emptySave(), start: { chapter: 24 } } as SaveData).has('Y')).toBe(true);
  });
});
