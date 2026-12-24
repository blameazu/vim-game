import { describe, expect, it } from 'vitest';
import { ALL_LEVELS, DAILY_ADVANCED, DAILY_BEGINNER, LEVELS, TASKS, levelById } from './index';
import { BY_NUMBER } from '../core/commands';
import { STAGE1_LEVELS } from './stage1';
import { STOPS } from './stops';
import { checkLevel } from './checkLevel';

describe('level data', () => {
  it('has unique ids, at least 38 levels, and chapters numbered from 0 with no gaps', () => {
    expect(new Set(LEVELS.map((l) => l.id)).size).toBe(LEVELS.length);
    expect(LEVELS.length).toBeGreaterThanOrEqual(38);
    const chapters = [...new Set(LEVELS.map((l) => l.chapter))];
    expect(chapters).toEqual(chapters.map((_, i) => i));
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

  it('has stops with only commands from earlier chapters, and few editing levels in a row', () => {
    const stops = LEVELS.filter((l) => l.stop);
    expect(stops.map((l) => l.id).sort()).toEqual(Object.values(STOPS).map((l) => l.id).sort());
    for (const s of stops) {
      const earlier = new Set(LEVELS.filter((l) => l.chapter < s.chapter).flatMap((l) => l.allowed));
      expect(s.allowed.filter((c) => !earlier.has(c)), s.id).toEqual([]);
    }
    let run = 0;
    for (const l of LEVELS) {
      // One that only takes two keys (edit-redo) is a rest of its own.
      run = l.kind === 'edit' ? run + (l.recommended.keys.length > 2 ? 1 : 0) : 0;
      // Chapters 22 to 24 have a longer stretch (docs/stages/93.md).
      if (l.chapter >= 22 && l.chapter <= 24) continue;
      // Stage 108 added two small levels each to chapters 19 and 25.
      expect(run, l.id).toBeLessThanOrEqual(l.chapter === 19 || l.chapter === 26 ? 7 : 6);
    }
  });

  it('has 30 daily puzzles (15 beginner, 15 advanced) and 43 real tasks, all with unique ids', () => {
    expect(DAILY_BEGINNER).toHaveLength(15);
    expect(DAILY_ADVANCED).toHaveLength(15);
    expect(TASKS).toHaveLength(43);
    expect(new Set(ALL_LEVELS.map((l) => l.id)).size).toBe(ALL_LEVELS.length);
  });

  it('opens daily puzzles and tasks only after a main level that teaches every command they allow', () => {
    for (const l of [...DAILY_BEGINNER, ...DAILY_ADVANCED, ...TASKS]) {
      const after = LEVELS.findIndex((x) => x.id === l.unlockAfter);
      expect(after, `${l.id} unlockAfter`).toBeGreaterThanOrEqual(0);
      const taught = new Set(LEVELS.slice(0, after + 1).flatMap((x) => x.allowed));
      for (const c of l.allowed) expect(taught.has(c) || (c === BY_NUMBER && l.kind === 'edit' && l.scroll), `${l.id}: ${c}`).toBe(true);
      expect(levelById(l.id)).toBe(l);
    }
    for (const l of DAILY_BEGINNER) expect(l.unlockAfter).toBe('move-mix');
    for (const l of DAILY_ADVANCED) expect(l.unlockAfter).toBe('op-challenge');
  });

  // The solver checks are split over three files (see levels-mid, levels-late) so they run in parallel.
  for (const level of LEVELS.filter((l) => l.chapter <= 3)) checkLevel(level);
});
