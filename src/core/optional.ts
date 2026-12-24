import type { LevelInfo } from './types';
import type { SaveData } from './storage';

/**
 * Chapters with commands that save a key here and there, but that nobody needs to go on (stage 108). They keep
 * their place and their numbers. Leaving them out closes nothing: what comes later is open without them, and no
 * recommended path outside them needs a command that only they teach (src/core/optional.test.ts).
 */
export const OPTIONAL_CHAPTERS: ReadonlySet<number> = new Set([21, 22]);

export const isOptional = (level: Pick<LevelInfo, 'chapter'>): boolean => OPTIONAL_CHAPTERS.has(level.chapter);

/** Every level is finished, apart from optional ones. */
export const pathDone = (levels: readonly LevelInfo[], save: SaveData): boolean => levels.every((l) => isOptional(l) || save.best[l.id]);

/** What comes after a level: an optional chapter only from another one. */
export function levelAfter<T extends LevelInfo>(levels: readonly T[], id: string): T | undefined {
  const i = levels.findIndex((l) => l.id === id);
  if (i < 0) return undefined;
  return levels.slice(i + 1).find((l) => !isOptional(l) || isOptional(levels[i]!));
}
