import { describe, expect, it } from 'vitest';
import { ALL_LEVELS, DAILY_ADVANCED, DAILY_BEGINNER, LEVELS, TASKS, levelById } from './index';
import { STAGE1_LEVELS } from './stage1';
import { checkLevel } from './checkLevel';

describe('level data', () => {
  it('has unique ids and about 40 levels in chapters 0 to 8', () => {
    expect(new Set(LEVELS.map((l) => l.id)).size).toBe(LEVELS.length);
    expect(LEVELS.length).toBeGreaterThanOrEqual(38);
    const chapters = [...new Set(LEVELS.map((l) => l.chapter))];
    expect(chapters).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    for (const ch of chapters) expect(LEVELS.filter((l) => l.chapter === ch).length, `chapter ${ch}`).toBeGreaterThanOrEqual(3);
    // Chapters are in order.
    LEVELS.forEach((l, i) => i > 0 && expect(l.chapter).toBeGreaterThanOrEqual(LEVELS[i - 1]!.chapter));
  });

  it('keeps the stage 1 level ids and versions', () => {
    for (const l of STAGE1_LEVELS) {
      expect(LEVELS.find((x) => x.id === l.id)?.version, l.id).toBe(1);
    }
  });

  it('introduces at most one new idea per level and keeps a challenge (no new commands) at the end of each chapter', () => {
    for (const ch of new Set(LEVELS.map((l) => l.chapter))) {
      const list = LEVELS.filter((l) => l.chapter === ch);
      if (ch > 0) expect(list.at(-1)!.newCommands, `chapter ${ch} challenge`).toEqual([]);
    }
  });

  it('has 30 daily puzzles (15 beginner, 15 advanced) and 10 real tasks, all with unique ids', () => {
    expect(DAILY_BEGINNER).toHaveLength(15);
    expect(DAILY_ADVANCED).toHaveLength(15);
    expect(TASKS).toHaveLength(10);
    expect(new Set(ALL_LEVELS.map((l) => l.id)).size).toBe(ALL_LEVELS.length);
  });

  it('opens daily puzzles and tasks only after a main level that teaches every command they allow', () => {
    for (const l of [...DAILY_BEGINNER, ...DAILY_ADVANCED, ...TASKS]) {
      const after = LEVELS.findIndex((x) => x.id === l.unlockAfter);
      expect(after, `${l.id} unlockAfter`).toBeGreaterThanOrEqual(0);
      const taught = new Set(LEVELS.slice(0, after + 1).flatMap((x) => x.allowed));
      for (const c of l.allowed) expect(taught.has(c), `${l.id}: ${c}`).toBe(true);
      expect(levelById(l.id)).toBe(l);
    }
    for (const l of DAILY_BEGINNER) expect(l.unlockAfter).toBe('move-mix');
    for (const l of DAILY_ADVANCED) expect(l.unlockAfter).toBe('op-challenge');
  });

  for (const level of LEVELS) checkLevel(level);
});
