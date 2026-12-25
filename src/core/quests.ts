import type { LevelInfo, PlayRecord } from './types';
import type { Quest, QuestWeek, SaveData } from './storage';
import { addDays, dayNumber } from './daily';
import { goodUses, masteryOf } from './growth';
import { weaknesses } from './review';

/**
 * Weekly quests (stage 5): three small goals per UTC week (Monday to Sunday).
 * They are chosen when the week is first seen and stored, so they never change
 * mid-week. A quest that is not done simply goes away: no penalty.
 */

const STEPS = new Set(['h', 'j', 'k', 'l', 'i', ':', ':wq']);

/** ISO week id ("2026-W50") and its Monday for a UTC date. */
export function isoWeek(date: string): { id: string; monday: string } {
  const day = dayNumber(date);
  // 1970-01-01 was a Thursday; ISO weeks start on Monday.
  const weekday = (((day + 3) % 7) + 7) % 7; // 0 = Monday
  const monday = addDays(date, -weekday);
  const thursday = addDays(monday, 3);
  const year = Number(thursday.slice(0, 4));
  const week = Math.floor((dayNumber(thursday) - dayNumber(`${year}-01-01`)) / 7) + 1;
  return { id: `${year}-W${String(week).padStart(2, '0')}`, monday };
}

export interface QuestContext {
  save: SaveData;
  main: readonly LevelInfo[];
  levelById: (id: string) => LevelInfo | undefined;
  /** Whether the daily puzzles are open for this player. */
  dailiesOpen: boolean;
  /** Commands the player has learned. */
  learned: ReadonlySet<string>;
}

/**
 * The command to practice this week: the one the player leaves out most,
 * else the learned command with the lowest mastery (never h j k l, i or :).
 */
export function skillToPractice(c: QuestContext): string | null {
  const weak = [...weaknesses(c.save, c.levelById).values()].filter((w) => c.learned.has(w.command) && !STEPS.has(w.command));
  weak.sort((a, b) => b.misses - a.misses || a.command.localeCompare(b.command));
  if (weak[0]) return weak[0].command;
  // Only commands some main level's recommended path uses can be "used well".
  const usable = [...c.learned].filter((cmd) => !STEPS.has(cmd) && cmd !== 'count' && c.main.some((l) => l.recommended.keys.includes(cmd)));
  usable.sort((a, b) => masteryOf(c.save, a).uses - masteryOf(c.save, b).uses || a.localeCompare(b));
  return usable[0] ?? null;
}

/** Levels finished in the seven days before a date. */
const levelsBefore = (save: SaveData, date: string): number => {
  const from = addDays(date, -7);
  return new Set(save.records.filter((r) => r.completed && r.startedAt.slice(0, 10) >= from && r.startedAt.slice(0, 10) < date).map((r) => r.levelId)).size;
};

/**
 * Choose this week's quests. The first levels take a minute each, so a new player gets larger numbers:
 * with the usual ones all three were done after five levels, and nothing was left for the week (stage 75).
 * The same for a player who finished many levels last week.
 */
export function chooseQuests(c: QuestContext, today?: string): Quest[] {
  const quick = Object.keys(c.save.best).length === 0 || (today !== undefined && levelsBefore(c.save, today) >= 10);
  const quests: Quest[] = [{ id: 'levels', target: quick ? 10 : 5 }];
  quests.push(c.dailiesOpen ? { id: 'daily', target: 3 } : { id: 'stars', target: quick ? 7 : 3 });
  const skill = skillToPractice(c);
  quests.push(skill ? { id: `skill:${skill}`, target: 3 } : { id: 'under', target: quick ? 5 : 2 });
  return quests;
}

/** Store this week's quests if the stored ones are from another week. Returns the same save otherwise. */
export function ensureWeek(c: QuestContext, today: string): SaveData {
  const { id } = isoWeek(today);
  if (c.save.growth.week?.id === id) return c.save;
  const week: QuestWeek = { id, quests: chooseQuests(c, today) };
  return { ...c.save, growth: { ...c.save.growth, week } };
}

/**
 * The goals of this week, when another device's clock is ahead and the merged save holds a later week's:
 * choosing them again after every sync would change them all week (stage 142).
 */
export function keepWeek(merged: SaveData, before: SaveData, today: string): SaveData {
  const { id } = isoWeek(today);
  const week = before.growth.week;
  if (week?.id !== id || !merged.growth.week || merged.growth.week.id <= id) return merged;
  return { ...merged, growth: { ...merged.growth, week } };
}

/** Finished plays inside a week. */
function weekPlays(save: SaveData, weekId: string): PlayRecord[] {
  // A year of plays has far fewer days than plays.
  const inWeek = new Map<string, boolean>();
  const isIn = (date: string) => {
    if (!inWeek.has(date)) inWeek.set(date, isoWeek(date).id === weekId);
    return inWeek.get(date)!;
  };
  // Kata rounds have their own daily XP and do not count toward quests.
  return save.records.filter((r) => r.completed && r.mode?.kind !== 'kata' && r.mode?.kind !== 'golf' && r.startedAt && isIn(r.startedAt.slice(0, 10)));
}

/** A quest id's kind and argument. Splits at the first colon only: a skill can start with one (`skill::s`). */
export function questParts(id: string): [string, string | undefined] {
  const i = id.indexOf(':');
  return i < 0 ? [id, undefined] : [id.slice(0, i), id.slice(i + 1)];
}

/** How far a quest is: count toward its target. */
export function questProgress(save: SaveData, weekId: string, quest: Quest, levelById: (id: string) => LevelInfo | undefined): number {
  const plays = weekPlays(save, weekId);
  const [kind, arg] = questParts(quest.id);
  const distinct = (rs: PlayRecord[]) => new Set(rs.map((r) => r.levelId)).size;
  let n = 0;
  switch (kind) {
    case 'levels':
      n = distinct(plays.filter((r) => r.stars >= 2));
      break;
    case 'daily':
      n = new Set(plays.filter((r) => r.mode?.kind === 'daily').map((r) => (r.mode?.kind === 'daily' ? `${r.mode.date}|${r.mode.tier}` : ''))).size;
      break;
    case 'stars':
      n = distinct(plays.filter((r) => r.stars >= 3));
      break;
    case 'under':
      n = distinct(
        plays.filter((r) => {
          const l = levelById(r.levelId);
          return !!l && r.totalKeys <= l.recommended.keys.length;
        }),
      );
      break;
    case 'skill':
      n = distinct(
        plays.filter((r) => {
          const l = levelById(r.levelId);
          return !!l && !!arg && goodUses(r, l).includes(arg);
        }),
      );
      break;
  }
  return Math.min(n, quest.target);
}

/** Mark finished quests of the stored week as done (XP.quest each). Returns the same save when nothing is new. */
export function syncQuests(save: SaveData, levelById: (id: string) => LevelInfo | undefined): SaveData {
  const week = save.growth.week;
  if (!week) return save;
  const done = week.quests
    .filter((q) => questProgress(save, week.id, q, levelById) >= q.target)
    .map((q) => `${week.id}|${q.id}`)
    .filter((key) => !save.growth.quests.includes(key));
  if (done.length === 0) return save;
  return { ...save, growth: { ...save.growth, quests: [...save.growth.quests, ...done] } };
}

export const questDone = (save: SaveData, weekId: string, quest: Quest) => save.growth.quests.includes(`${weekId}|${quest.id}`);
