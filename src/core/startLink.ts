import { isNewcomer } from './newcomer';
import { isUnlocked } from './progress';
import type { SaveData } from './storage';
import type { LevelInfo } from './types';

/**
 * A guide for people who search (src/site/) links to the level that practices its commands, with `?start=1`. Somebody
 * who never played starts in that chapter, as if they had chosen it on the page with all chapters. Anybody else keeps
 * the progress they have: a level that is still locked says so at home.
 */
export function startFromLink(levels: readonly LevelInfo[], levelId: string, search: string, save: SaveData, now: Date): SaveData {
  const i = levels.findIndex((l) => l.id === levelId);
  if (i < 0 || new URLSearchParams(search).get('start') !== '1' || !isNewcomer(save) || isUnlocked(levels, i, save)) return save;
  return { ...save, start: { chapter: levels[i]!.chapter, at: now.toISOString() } };
}
