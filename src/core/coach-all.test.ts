import { describe, expect, it } from 'vitest';
import { coach } from './coach';
import { simulate } from './motions';
import { learnedCommands, topicCommands } from './progress';
import { splitCommands } from './commands';
import { solveShortest } from './solver';
import { ALL_LEVELS, LEVELS } from '../levels';
import { enPages } from '../i18n/en-pages';
import { coachWhy } from '../ui/coachText';
import type { Level } from './types';

/** What the coach may suggest: the same rule as the app (learned so far and allowed here). */
function learnedFor(l: Level): Set<string> {
  const i = LEVELS.indexOf(l);
  const upTo = i >= 0 ? i : LEVELS.findIndex((x) => x.id === l.unlockAfter);
  const learned = learnedCommands(LEVELS, upTo);
  return new Set(l.allowed.filter((c) => learned.has(c)));
}

// A beginner who only knows h j k l plays every movement level. The coach must name
// something they did not use, explain it, and stay short.
describe('coach on a plain h j k l path, every movement level', () => {
  for (const level of ALL_LEVELS) {
    if (level.kind !== 'move' || level.recommended.keys.every((k) => 'hjkl'.includes(k))) continue;
    it(level.id, () => {
      const naive = solveShortest(level.text, level.start, level.goals, ['h', 'j', 'k', 'l'])!;
      expect(naive.length).toBeGreaterThan(level.recommended.keys.length);
      const report = coach({
        level,
        learned: learnedFor(level),
        player: { keys: naive.keys, frames: simulate(level.text, level.start, naive.keys) },
        better: { keys: level.recommended.keys, frames: simulate(level.text, level.start, level.recommended.keys) },
        bestLength: level.best.keys.length,
        bestProven: level.best.proven,
        topic: topicCommands(LEVELS, level),
      });
      const tip = report.tip;
      expect(['segment', 'habit', 'compare']).toContain(tip.kind);
      const missed = 'missed' in tip ? tip.missed : [];
      expect(missed.length, 'names a missed command').toBeGreaterThan(0);
      // It teaches what this level is about: missed commands come from the recommended path.
      const own = new Set(splitCommands(level.recommended.keys).flatMap((c) => c.parts));
      for (const m of missed) {
        expect('hjkl').not.toContain(m);
        expect(own.has(m), `${m} is in the recommended path`).toBe(true);
      }
      const text = `${enPages.coach.tip(tip)} ${coachWhy(tip, level.recommended.reason.en)}`;
      expect(text).not.toMatch(/undefined|NaN|``/);
      expect(text.split(/[.!](\s|$)/).filter((x) => x.trim()).length, text).toBeLessThanOrEqual(6);
    });
  }
});

describe('topicCommands', () => {
  const byId = (id: string) => ALL_LEVELS.find((l) => l.id === id)!;
  it("is a level's new commands, or its chapter's for practice levels, dailies and tasks", () => {
    expect([...topicCommands(LEVELS, byId('obj-word'))]).toEqual(['iw', 'aw']);
    expect([...topicCommands(LEVELS, byId('dot-change'))]).toEqual(['.']);
    expect([...topicCommands(LEVELS, byId('task-rename'))]).toEqual(['.']);
    expect(topicCommands(LEVELS, byId('daily-a07')).has('c')).toBe(true);
  });
});
