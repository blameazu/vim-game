import { describe, expect, it } from 'vitest';
import { DAILY_BEGINNER, LEVELS, TASKS, levelById, nextLevel } from './outline';
import { ALL_LEVELS, LEVELS as WHOLE } from './index';
import { outlineModule, outlines } from './outlineOf';
import { wholeLevel } from './whole';

describe('the levels as the home screen loads them', () => {
  it('has every level in the same order, and finds the whole one again', () => {
    expect(LEVELS.map((l) => l.id)).toEqual(WHOLE.map((l) => l.id));
    for (const l of ALL_LEVELS) expect(wholeLevel(levelById(l.id)!)).toBe(l);
    expect(nextLevel(LEVELS[0]!.id)).toBe(LEVELS[1]);
    expect(nextLevel(LEVELS.at(-1)!.id)).toBeUndefined();
  });

  it('leaves out the texts, targets, missions and hints', () => {
    for (const l of [...LEVELS, ...DAILY_BEGINNER, ...TASKS]) for (const part of ['text', 'target', 'goals', 'intro', 'hints']) expect(l).not.toHaveProperty(part);
  });

  it('is the same list in the built game', async () => {
    const built = (await import(/* @vite-ignore */ `data:text/javascript,${encodeURIComponent(outlineModule())}`)) as { OUTLINES: unknown };
    expect(built.OUTLINES).toEqual(outlines());
  });
});
