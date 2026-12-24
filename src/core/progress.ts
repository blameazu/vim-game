import { addRecord, setPersonalBest } from './storage';
import type { CommandIntro, Key, Level, LevelInfo, PlayRecord } from './types';
import type { SaveData } from './storage';

/** The level where the player chose to start (index 0 unless they skipped ahead). Everything before it is open. */
export function startIndex(levels: readonly LevelInfo[], save: SaveData): number {
  const chapter = save.start?.chapter ?? 0;
  return Math.max(0, levels.findIndex((l) => l.chapter === chapter));
}

/** Finished, or left out as known: what opens after this level is open. */
export function isPast(levels: readonly LevelInfo[], levelId: string, save: SaveData): boolean {
  if (save.best[levelId]) return true;
  const i = levels.findIndex((l) => l.id === levelId);
  return i >= 0 && i < startIndex(levels, save);
}

/** A level is open if it is the first one, was finished before, the previous one was finished, or the player starts there or later. */
export function isUnlocked(levels: readonly LevelInfo[], index: number, save: SaveData): boolean {
  if (index <= startIndex(levels, save)) return true;
  const done = (i: number) => !!levels[i] && !!save.best[levels[i].id];
  // A stop never closes the level after it: that one may have been open before the stop was added.
  return done(index) || done(index - 1) || (!!levels[index - 1]?.stop && done(index - 2));
}

/** Best stars for a level. Stars from an older version of it count too: a change of ours takes nothing away. */
export function bestStars(level: LevelInfo, save: SaveData): number {
  return save.best[level.id]?.stars ?? 0;
}

/** Levels added or moved behind a player come one or two at a time; a longer gap is a part of the path they left out. */
const SHORT_GAP = 2;

/**
 * The next level on the path: from where the player started, then levels that were added
 * behind them later, and then what they left out.
 */
export function firstUnfinished(levels: readonly LevelInfo[], save: SaveData): number {
  const start = startIndex(levels, save);
  const open = (i: number) => i < levels.length && !save.best[levels[i]!.id];
  let place = start;
  while (place < levels.length) {
    let end = place;
    while (open(end)) end++;
    const passedBy = place > start && end < levels.length && end - place <= SHORT_GAP;
    if (end > place && !passedBy) break;
    place = end + 1;
  }
  const ahead = place < levels.length ? place : levels.findIndex((l, i) => i >= start && !save.best[l.id]);
  const i = ahead === -1 ? levels.findIndex((l) => !save.best[l.id]) : ahead;
  return i === -1 ? levels.length - 1 : i;
}

/** Every command name the player has met up to and including this level. */
export function learnedCommands(levels: readonly LevelInfo[], index: number): Set<string> {
  const out = new Set<string>();
  levels.slice(0, index + 1).forEach((l) => l.allowed.forEach((a) => out.add(a)));
  return out;
}

/** Commands from every main level up to the last one the player finished or skipped as known. */
export function learnedSoFar(levels: readonly LevelInfo[], save: SaveData): Set<string> {
  let last = startIndex(levels, save) - 1;
  levels.forEach((l, i) => {
    if (save.best[l.id]) last = Math.max(last, i);
  });
  return last < 0 ? new Set() : learnedCommands(levels, last);
}

/** Commands the coach may suggest in a level: learned so far and allowed there. */
export function coachCommands(levels: readonly LevelInfo[], index: number): Set<string> {
  const allowed = new Set(levels[index]?.allowed ?? []);
  return new Set([...learnedCommands(levels, index)].filter((c) => allowed.has(c)));
}

export interface CheatEntry extends CommandIntro {
  chapter: number;
  levelId: string;
}

/** Commands introduced by finished levels, skipped ones and the current one, for the cheat sheet. */
export function cheatSheet(levels: readonly LevelInfo[], save: SaveData, currentId?: string): CheatEntry[] {
  const start = startIndex(levels, save);
  return levels
    .filter((l, i) => save.best[l.id] || i < start || l.id === currentId)
    .flatMap((l) => l.newCommands.map((c) => ({ ...c, chapter: l.chapter, levelId: l.id })));
}

/** The best known path: the level's own, or a shorter one the player found. */
export function bestKnown(level: Level, save: SaveData): { keys: Key[]; proven: boolean; mine: boolean } {
  const pb = save.personalBest[level.id];
  if (pb && pb.levelVersion === level.version && pb.keys.length < level.best.keys.length) {
    return { keys: pb.keys, proven: false, mine: true };
  }
  return { keys: level.best.keys, proven: level.best.proven, mine: false };
}

/**
 * Save a finished play. If it beats a best known path that was never proven
 * shortest, it becomes the player's personal best. Returns the new save and
 * the best known path from before this play (for the result screen).
 */
export function saveFinishedPlay(
  save: SaveData,
  level: Level,
  record: PlayRecord,
): { save: SaveData; known: ReturnType<typeof bestKnown> } {
  const known = bestKnown(level, save);
  let next = addRecord(save, record);
  if (record.completed && !known.proven && record.totalKeys < known.keys.length) {
    next = setPersonalBest(next, level.id, { levelVersion: level.version, keys: record.keys.map((k) => k.key) });
  }
  return { save: next, known };
}

/**
 * What a level is about, for the coach: its new commands, or for practice levels,
 * challenges, daily puzzles and tasks, the commands its chapter introduced.
 */
export function topicCommands(levels: readonly LevelInfo[], level: LevelInfo): Set<string> {
  const names = (ls: readonly LevelInfo[]) =>
    ls.flatMap((l) => l.newCommands.flatMap((c) => c.keys.split(' '))).map((k) => (k === '1-9' ? 'count' : k));
  const own = names([level]);
  const list = own.length ? own : names(levels.filter((l) => l.chapter === level.chapter));
  return new Set(list.filter((k) => level.allowed.includes(k)));
}
