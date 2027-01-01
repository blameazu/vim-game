import { parOf, starsFor } from './scoring';
import { countsAsBest, type SaveData } from './storage';
import type { LevelInfo } from './types';

/**
 * When a level starts to give stars for more keys than before (stage 153), plays from before count by the new number.
 * Stars only go up. Returns the same save when nothing is new.
 */
export function regrade(save: SaveData, levelById: (id: string) => LevelInfo | undefined): SaveData {
  let best = save.best;
  for (const r of save.records) {
    const had = best[r.levelId];
    if (!had || had.stars >= 3 || !countsAsBest(r)) continue;
    const level = levelById(r.levelId);
    if (!level || level.version !== r.levelVersion) continue;
    const stars = starsFor(true, r.totalKeys, parOf(level), r.hintsUsed);
    if (stars > had.stars) best = { ...best, [r.levelId]: { ...had, stars } };
  }
  return best === save.best ? save : { ...save, best };
}
