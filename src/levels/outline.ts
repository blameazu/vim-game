import type { LevelInfo } from '../core/types';
import { OUTLINES } from './outlineData';

/**
 * The levels without their texts, targets, missions and hints: all that the home screen and the pages around a
 * level need. Import from here, not from src/levels, in everything the home screen loads. The page of a level gets
 * the whole of it with `wholeLevel` (src/levels/whole.ts).
 */
export const { LEVELS, DAILY_BEGINNER, DAILY_ADVANCED, TASKS } = OUTLINES;

const BY_ID = new Map([...LEVELS, ...DAILY_BEGINNER, ...DAILY_ADVANCED, ...TASKS].map((l) => [l.id, l]));

export function levelById(id: string): LevelInfo | undefined {
  return BY_ID.get(id);
}

export function nextLevel(id: string): LevelInfo | undefined {
  const i = LEVELS.findIndex((l) => l.id === id);
  return i >= 0 ? LEVELS[i + 1] : undefined;
}
