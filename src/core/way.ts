import type { LevelInfo } from './types';
import type { SaveData } from './storage';
import { isOptional, pathDone } from './optional';
import { firstUnfinished } from './progress';
import { MASTERY_STEPS } from './growth';
import { neverUsed } from './review';

/** The path in five parts, by the first chapter of each. Their names are in `strings.parts`. */
export const PART_STARTS = [0, 5, 9, 17, 24] as const;

export const partOf = (chapter: number): number => PART_STARTS.filter((from) => from <= chapter).length - 1;

export interface PartProgress {
  part: number;
  done: number;
  total: number;
}

export function partProgress(levels: readonly LevelInfo[], save: SaveData): PartProgress[] {
  return PART_STARTS.map((_, part) => {
    // An optional level counts once it is finished, so a part can be full without them.
    const own = levels.filter((l) => partOf(l.chapter) === part && (!isOptional(l) || save.best[l.id]));
    return { part, done: own.filter((l) => save.best[l.id]).length, total: own.length };
  });
}

/** The part the next level is in, or null when the path is finished. */
export function currentPart(levels: readonly LevelInfo[], save: SaveData): number | null {
  if (pathDone(levels, save)) return null;
  return partOf(levels[firstUnfinished(levels, save)]!.chapter);
}

/** This many good uses (mastery 3 of 5) and a command counts as well practiced. */
const PRACTICED = MASTERY_STEPS[2];

/**
 * Commands from finished levels, and how many commands were used well several times. Those count as learned too:
 * who started further on (save.start) knew them before.
 */
export function commandCount(levels: readonly LevelInfo[], save: SaveData): { learned: number; practiced: number } {
  const learned = new Set(levels.filter((l) => save.best[l.id]).flatMap((l) => l.newCommands.flatMap((c) => c.keys.split(' '))));
  const practiced = Object.keys(save.growth.uses).filter((c) => save.growth.uses[c]!.length >= PRACTICED);
  // The level that teaches counts calls them 1-9.
  for (const c of practiced) learned.add(c === 'count' ? '1-9' : c);
  return { learned: learned.size, practiced: practiced.length };
}

/**
 * The commands of the last day before today, when it had new levels, oldest first, for the first look at home on a new day.
 * Without those the player got through without. Empty once a level was finished today: the player is back in.
 */
export function learnedLastTime(levels: readonly LevelInfo[], save: SaveData, today: string, max = 4): string[] {
  const first = new Map<string, string>();
  let played = '';
  for (const r of save.records) {
    if (!r.completed) continue;
    const day = r.startedAt.slice(0, 10);
    if (day < today && day > played) played = day;
    if (r.mode) continue;
    if (day >= today) return [];
    if (day < (first.get(r.levelId) ?? '~')) first.set(r.levelId, day);
  }
  const own = levels.filter((l) => first.has(l.id) && l.newCommands.length > 0);
  const last = own.reduce((day, l) => (first.get(l.id)! > day ? first.get(l.id)! : day), '');
  // Only practice on the last day: what came before it was not "last time".
  if (last !== played) return [];
  const skipped = neverUsed(save, levels);
  const keysOf = (of: readonly LevelInfo[]) => of.flatMap((l) => l.newCommands.map((c) => c.keys));
  // A count is introduced twice, for moves and for `.`: only the first time is it something new.
  // What came before the chapter they started at is not new either.
  const known = new Set(keysOf([...own.filter((l) => first.get(l.id)! < last), ...levels.filter((l) => l.chapter < (save.start?.chapter ?? 0))]));
  return keysOf(own.filter((l) => first.get(l.id) === last && !l.stop)).filter((c) => !known.has(c) && !skipped(c)).slice(-max);
}
