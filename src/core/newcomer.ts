import { allPlayed, isOptional, levelAfter, pathDone } from './optional';
import type { Key, LevelInfo, MoveLevel, Pos } from './types';
import type { Frame } from './motions';
import type { SaveData } from './storage';
import { partOf } from './way';

/** What a player sees in the first minutes: the race on the first visit, and what a finished chapter gave them. */

/** No level finished and no chapter chosen yet: the home screen says what the game is. */
export const isNewcomer = (save: SaveData): boolean => Object.keys(save.best).length === 0 && !save.start?.chapter;

/** The walk a beginner takes: to each target line by line, then letter by letter. */
export function stepByStep(level: MoveLevel): Key[] {
  const keys: Key[] = [];
  let at: Pos = level.start;
  for (const g of level.goals) {
    const down = g.line - at.line;
    const right = g.ch - at.ch;
    keys.push(...Array<Key>(Math.abs(down)).fill(down > 0 ? 'j' : 'k'), ...Array<Key>(Math.abs(right)).fill(right > 0 ? 'l' : 'h'));
    at = g;
  }
  return keys;
}

/**
 * Where the recommended path of that level puts the cursor, key by key. Written down, so that the first
 * visit does not load every motion to show two short walks; a test compares both with the real ones.
 */
const FAST_STOPS: readonly (readonly [number, number])[] = [[0, 0], [0, 6], [0, 8], [0, 11], [1, 11], [1, 16], [1, 21], [1, 16], [1, 11]];

/** The two walks of the race, as frames: letter by letter, and the recommended path. */
export function raceFrames(level: MoveLevel): { slow: Frame[]; fast: Frame[] } {
  const frame = (line: number, ch: number): Frame => ({ text: level.text, cursor: { line, ch }, mode: 'normal' });
  let { line, ch } = level.start;
  const slow = [frame(line, ch)];
  for (const key of stepByStep(level)) {
    if (key === 'j') line++;
    else if (key === 'k') line--;
    else ch += key === 'l' ? 1 : -1;
    slow.push(frame(line, ch));
  }
  return { slow, fast: FAST_STOPS.map(([l, c]) => frame(l, c)) };
}

export interface ChapterDone {
  chapter: number;
  /** Commands the chapter taught, in order. */
  commands: string[];
  next?: { chapter: number; commands: string[] };
  /** Chapters in between that can be left out. */
  optional: number[];
  /** Levels finished, this one included, of all main levels; `half` when this chapter took the player past the middle. */
  levels: { done: number; total: number; half: boolean };
  /** Nothing is left on the player's path (core/optional.ts). */
  pathDone: boolean;
  /** The chapter they chose to start at, when levels before it were never played. */
  startedAt?: number;
  /** Chapters of the same part of the path (core/way.ts) that are not finished yet. */
  partLeft: number;
  /** Real tasks this level opened. */
  tasks: LevelInfo[];
}

const commandsOf = (levels: readonly LevelInfo[], chapter: number): string[] => [
  ...new Set(levels.filter((l) => l.chapter === chapter).flatMap((l) => l.newCommands.map((c) => c.keys))),
];

/** The chapter that finishing `level` for the first time completed, or null. */
export function chapterJustDone(levels: readonly LevelInfo[], level: LevelInfo, before: SaveData, tasks: readonly LevelInfo[] = []): ChapterDone | null {
  if (!levels.includes(level) || before.best[level.id]) return null;
  const { chapter } = level;
  const after = { ...before, best: { ...before.best, [level.id]: { levelVersion: level.version, stars: 1, keys: 1 } } };
  if (!levels.every((l) => l.chapter !== chapter || l === level || before.best[l.id])) return null;
  const done = levels.filter((l) => l === level || before.best[l.id]).length;
  const inChapter = levels.filter((l) => l.chapter === chapter);
  const next = levelAfter(levels, inChapter.at(-1)!.id)?.chapter;
  const optional = [...new Set(levels.filter((l) => isOptional(l) && l.chapter > chapter && l.chapter < (next ?? 0)).map((l) => l.chapter))];
  const open = levels.filter((l) => l.chapter !== chapter && !isOptional(l) && partOf(l.chapter) === partOf(chapter) && !before.best[l.id]);
  return {
    chapter,
    commands: commandsOf(levels, chapter),
    optional,
    pathDone: pathDone(levels, after),
    ...(allPlayed(levels, after) || !before.start?.chapter ? {} : { startedAt: before.start.chapter }),
    partLeft: new Set(open.map((l) => l.chapter)).size,
    levels: { done, total: levels.length, half: done * 2 >= levels.length && (done - inChapter.length) * 2 < levels.length },
    tasks: tasks.filter((l) => l.unlockAfter === level.id),
    ...(next === undefined ? {} : { next: { chapter: next, commands: commandsOf(levels, next) } }),
  };
}

/** The level that teaches the last of the moves endless practice starts with. */
export const ENDLESS_READY = 'move-w-b';

/** The level after which every move of the daily set (`DAILY_SKILLS`) has been taught. */
export const DAILY_SET_AFTER = 'move-mix';

/** The optional window levels wait until the player can edit: several files at once are little use before that. */
export const WINDOWS_AFTER = 'dot-challenge';

/** Point to endless practice when its first moves are learned, and once more at the end of that chapter, until it has been tried. */
export function inviteToEndless(levels: readonly LevelInfo[], level: LevelInfo, before: SaveData, roundsPlayed: number): boolean {
  if (roundsPlayed > 0 || before.best[level.id]) return false;
  const ready = levels.find((l) => l.id === ENDLESS_READY);
  if (!ready) return false;
  return level.id === ENDLESS_READY || (level.chapter === ready.chapter && !!before.best[ENDLESS_READY] && chapterJustDone(levels, level, before) !== null);
}
