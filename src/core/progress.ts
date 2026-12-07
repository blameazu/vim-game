import type { Level } from './types';
import type { SaveData } from './storage';

/** A level is open if it is the first one or the previous one was finished. */
export function isUnlocked(levels: readonly Level[], index: number, save: SaveData): boolean {
  if (index <= 0) return true;
  const prev = levels[index - 1];
  return !!prev && !!save.best[prev.id];
}

/** Best stars for a level, ignoring results from older level versions. */
export function bestStars(level: Level, save: SaveData): number {
  const b = save.best[level.id];
  return b && b.levelVersion === level.version ? b.stars : 0;
}

export function firstUnfinished(levels: readonly Level[], save: SaveData): number {
  const i = levels.findIndex((l) => !save.best[l.id]);
  return i === -1 ? levels.length - 1 : i;
}
