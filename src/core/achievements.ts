import { allPlayed, isOptional } from './optional';
import type { LevelInfo } from './types';
import type { SaveData } from './storage';
import { AREAS, MAX_MASTERY, areaProgress, masteryOf, rankIn, type Belt, BELTS } from './growth';
import { playedOnDay } from './daily';
import { splitCommands } from './commands';

/**
 * Achievements (stage 5). Each is a plain check on the save, so old players
 * get theirs at once. Earned ones are copied into `save.growth.achieved`, so
 * they are never lost when old records are dropped.
 */

export interface AchievementContext {
  save: SaveData;
  main: readonly LevelInfo[];
  tasks: readonly LevelInfo[];
  levelById: (id: string) => LevelInfo | undefined;
}

export interface Achievement {
  id: string;
  /** Group for the achievement wall. */
  group: 'path' | 'chapters' | 'daily' | 'dojo';
  check: (c: AchievementContext) => boolean;
}

const finished = (c: AchievementContext) => c.save.records.filter((r) => r.completed);
const levelOf = (c: AchievementContext, id: string) => c.levelById(id);
const chapterLevels = (c: AchievementContext, chapter: number) => c.main.filter((l) => l.chapter === chapter);
const allDone = (c: AchievementContext, ls: readonly LevelInfo[]) => ls.length > 0 && ls.every((l) => c.save.best[l.id]);
const allThree = (c: AchievementContext, ls: readonly LevelInfo[]) => ls.length > 0 && ls.every((l) => (c.save.best[l.id]?.stars ?? 0) >= 3);
const optionalTask = (c: AchievementContext, l: LevelInfo) => c.main.some((m) => m.id === l.unlockAfter && isOptional(m));
const rank = (c: AchievementContext) => rankIn(c.save, c.main, c.tasks);
const beltAtLeast = (c: AchievementContext, belt: Belt) => BELTS.indexOf(rank(c).belt) >= BELTS.indexOf(belt);
const chapters = (c: AchievementContext) => [...new Set(c.main.map((l) => l.chapter))];

/** A chapter finished with no hint in any of its levels (a finished play without hints for each). */
function cleanChapter(c: AchievementContext): boolean {
  const clean = new Set(finished(c).filter((r) => r.hintsUsed === 0).map((r) => r.levelId));
  return chapters(c).some((ch) => {
    const ls = chapterLevels(c, ch);
    return ls.length > 0 && ls.every((l) => clean.has(l.id));
  });
}

function dailyDays(c: AchievementContext): Set<string> {
  return new Set(finished(c).filter((r) => r.mode?.kind === 'daily' && playedOnDay(r)).map((r) => (r.mode as { date: string }).date));
}

export const ACHIEVEMENTS: readonly Achievement[] = [
  // The path coach: playing well.
  { id: 'first-level', group: 'path', check: (c) => c.main.some((l) => c.save.best[l.id]) },
  { id: 'three-stars', group: 'path', check: (c) => Object.values(c.save.best).some((b) => b.stars >= 3) },
  {
    id: 'under-par',
    group: 'path',
    check: (c) =>
      finished(c).some((r) => {
        const l = levelOf(c, r.levelId);
        return !!l && l.version === r.levelVersion && r.totalKeys < l.recommended.keys.length;
      }),
  },
  { id: 'new-best-known', group: 'path', check: (c) => Object.keys(c.save.personalBest).length > 0 },
  {
    id: 'comeback',
    group: 'path',
    // Finish a level with more stars than an earlier finish of it.
    check: (c) => {
      const seen = new Map<string, number>();
      for (const r of finished(c)) {
        const before = seen.get(r.levelId);
        if (before !== undefined && r.stars > before) return true;
        seen.set(r.levelId, Math.max(before ?? 0, r.stars));
      }
      return false;
    },
  },
  {
    id: 'dot-trick',
    group: 'path',
    check: (c) => finished(c).some((r) => splitCommands(r.keys.map((k) => k.key)).filter((u) => u.parts.includes('.')).length >= 3),
  },
  { id: 'no-hints-chapter', group: 'path', check: cleanChapter },

  // Chapters and tasks.
  { id: 'survivor', group: 'chapters', check: (c) => allDone(c, chapterLevels(c, 0)) },
  { id: 'mover', group: 'chapters', check: (c) => allDone(c, c.main.filter((l) => l.chapter <= 4)) },
  // Along the long middle of the path, where nothing else is new.
  { id: 'no-repeat', group: 'chapters', check: (c) => allDone(c, c.main.filter((l) => l.chapter <= 12)) },
  { id: 'find-change', group: 'chapters', check: (c) => allDone(c, c.main.filter((l) => l.chapter <= 18)) },
  { id: 'ctrl-hand', group: 'chapters', check: (c) => allDone(c, c.main.filter((l) => l.chapter <= 24 && !isOptional(l))) },
  { id: 'only-looking', group: 'chapters', check: (c) => c.main.filter((l) => l.stop && c.save.best[l.id]).length >= 10 },
  { id: 'editor', group: 'chapters', check: (c) => allPlayed(c.main, c.save) },
  { id: 'perfect-chapter', group: 'chapters', check: (c) => chapters(c).some((ch) => allThree(c, chapterLevels(c, ch))) },
  { id: 'all-three-stars', group: 'chapters', check: (c) => allThree(c, c.main) },
  { id: 'first-task', group: 'chapters', check: (c) => c.tasks.some((l) => c.save.best[l.id]) },
  // A task that an optional chapter opens is as optional as the chapter.
  { id: 'all-tasks', group: 'chapters', check: (c) => allDone(c, c.tasks.filter((l) => !optionalTask(c, l))) },

  // Daily puzzles and review.
  { id: 'first-daily', group: 'daily', check: (c) => c.save.growth.dailies.length > 0 },
  {
    id: 'both-tiers',
    group: 'daily',
    check: (c) => {
      const d = c.save.growth.dailies;
      return d.some((x) => x.endsWith('|beginner') && d.includes(x.replace('|beginner', '|advanced')));
    },
  },
  // Seven different days, not in a row: missing a day never takes it away.
  { id: 'seven-days', group: 'daily', check: (c) => dailyDays(c).size >= 7 },
  { id: 'first-review', group: 'daily', check: (c) => c.save.growth.reviews.length > 0 },
  { id: 'first-quest', group: 'daily', check: (c) => c.save.growth.quests.length > 0 },

  // The dojo.
  { id: 'yellow-belt', group: 'dojo', check: (c) => beltAtLeast(c, 'yellow') },
  { id: 'green-belt', group: 'dojo', check: (c) => beltAtLeast(c, 'green') },
  { id: 'black-belt', group: 'dojo', check: (c) => beltAtLeast(c, 'black') },
  { id: 'master-one', group: 'dojo', check: (c) => Object.keys(c.save.growth.uses).some((cmd) => masteryOf(c.save, cmd).level >= MAX_MASTERY) },
  { id: 'half-area', group: 'dojo', check: (c) => AREAS.some((a) => areaProgress(c.save, a) >= 0.5) },
];

/**
 * Add newly earned achievements to the save (in list order). Returns the same
 * save when nothing is new. Earned ones are never removed.
 */
export function syncAchievements(c: AchievementContext): SaveData {
  const have = new Set(c.save.growth.achieved);
  const fresh = ACHIEVEMENTS.filter((a) => !have.has(a.id) && a.check(c)).map((a) => a.id);
  if (fresh.length === 0) return c.save;
  return { ...c.save, growth: { ...c.save.growth, achieved: [...c.save.growth.achieved, ...fresh] } };
}

/** Achievements earned between two saves, in order. */
export function newAchievements(before: SaveData, after: SaveData): string[] {
  const had = new Set(before.growth.achieved);
  return after.growth.achieved.filter((id) => !had.has(id));
}
