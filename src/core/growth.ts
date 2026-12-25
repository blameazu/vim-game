import type { LevelInfo, PlayRecord } from './types';
import type { Growth, SaveData } from './storage';
import { splitCommands } from './commands';
import { playedOnDay, utcDate } from './daily';

/**
 * Stage 4 growth: XP, rank (belt) and command mastery. Everything comes from
 * play records, so old saves get their progress at once. Evidence is copied
 * into `save.growth`, so XP and mastery never go down when old records are
 * dropped or a level changes.
 */

export const XP = {
  levelBase: 10,
  taskBase: 20,
  perStar: 5,
  daily: 15,
  review: 10,
  quest: 30,
  /** Per kata round, for at most `kataPerDay` rounds a day. */
  kata: 10,
  kataPerDay: 3,
} as const;

/** Good uses needed for mastery 1 to 5. */
export const MASTERY_STEPS = [1, 3, 6, 10, 15] as const;
export const MAX_MASTERY = MASTERY_STEPS.length;

/** Typing commands, not a technique to master. */
const NOT_A_SKILL = new Set([':', ':wq']);

const dayOf = (r: PlayRecord) => utcDate(new Date(r.startedAt || 0));

/**
 * Commands used well in a finished play: the recommended path uses the
 * command, the player used it too, and the play was no longer than the
 * recommended path. Easy levels cannot raise commands they do not need.
 */
export function goodUses(record: PlayRecord, level: LevelInfo): string[] {
  if (!record.completed || record.levelVersion !== level.version) return [];
  if (record.totalKeys > level.recommended.keys.length) return [];
  const used = new Set(splitCommands(record.keys.map((k) => k.key)).flatMap((c) => c.parts));
  const needed = new Set(splitCommands(level.recommended.keys).flatMap((c) => c.parts));
  return [...needed].filter((c) => used.has(c) && !NOT_A_SKILL.has(c));
}

const union = (a: readonly string[], b: Iterable<string>) => {
  const set = new Set(a);
  for (const x of b) set.add(x);
  return set.size === a.length ? (a as string[]) : [...set];
};

/** Copy growth evidence from the records into the save. Returns the same save when nothing is new. */
export function syncGrowth(save: SaveData, levelById: (id: string) => LevelInfo | undefined): SaveData {
  const dailies: string[] = [];
  const reviews: string[] = [];
  const kata: Record<string, number> = {};
  const uses = new Map<string, string[]>();
  for (const r of save.records) {
    if (!r.completed) continue;
    if (r.mode?.kind === 'daily') dailies.push(`${r.mode.date}|${r.mode.tier}`);
    if (r.mode?.kind === 'kata') kata[dayOf(r)] = Math.min(XP.kataPerDay, (kata[dayOf(r)] ?? 0) + 1);
    // A review card moves up on 3 stars without a hint (see review.applyReview).
    if (r.mode?.kind === 'review' && r.stars === 3 && r.hintsUsed === 0) reviews.push(`${r.mode.command}|${dayOf(r)}`);
    const level = levelById(r.levelId);
    if (!level) continue;
    for (const c of goodUses(r, level)) uses.set(c, [...(uses.get(c) ?? []), `${r.levelId}|${dayOf(r)}`]);
  }
  const g = save.growth;
  const next: Growth = { ...g, dailies: union(g.dailies, dailies), reviews: union(g.reviews, reviews), uses: { ...g.uses } };
  let changed = next.dailies !== g.dailies || next.reviews !== g.reviews;
  // Kata rounds per day only go up (records may be dropped later).
  for (const [date, n] of Object.entries(kata)) {
    if (n > (g.kata[date] ?? 0)) {
      next.kata = { ...next.kata, [date]: n };
      changed = true;
    }
  }
  for (const [c, list] of uses) {
    const before = g.uses[c] ?? [];
    // More than the top step is never needed.
    const merged = union(before, list).slice(0, MASTERY_STEPS[MAX_MASTERY - 1]);
    if (merged.length !== before.length) {
      next.uses[c] = merged;
      changed = true;
    }
  }
  return changed ? { ...save, growth: next } : save;
}

export interface XpBreakdown {
  levels: number;
  tasks: number;
  dailies: number;
  reviews: number;
  quests: number;
  kata: number;
  total: number;
}

/**
 * XP from first finishing a level (10 + 5 per star, best stars only), real
 * tasks (20 + 5 per star), daily puzzles (15 per date and tier) and review
 * cards moved up (10, once a day per card). Replaying never earns twice.
 */
export function xpOf(save: SaveData, main: readonly LevelInfo[], tasks: readonly LevelInfo[]): XpBreakdown {
  // Any version counts: a level that changed keeps the XP it gave.
  const fromBest = (ls: readonly LevelInfo[], base: number) =>
    ls.reduce((n, l) => {
      const b = save.best[l.id];
      return b ? n + base + Math.min(3, Math.max(0, b.stars)) * XP.perStar : n;
    }, 0);
  const levels = fromBest(main, XP.levelBase);
  const t = fromBest(tasks, XP.taskBase);
  const dailies = save.growth.dailies.length * XP.daily;
  const reviews = save.growth.reviews.length * XP.review;
  const quests = save.growth.quests.length * XP.quest;
  const kata = Object.values(save.growth.kata).reduce((n, rounds) => n + Math.min(XP.kataPerDay, rounds) * XP.kata, 0);
  return { levels, tasks: t, dailies, reviews, quests, kata, total: levels + t + dailies + reviews + quests + kata };
}

/** XP needed to reach a rank: 0, 50, 150, 300, 500, ... (each rank needs 50 more than the last). */
export const xpForRank = (rank: number): number => 25 * (rank - 1) * rank;

export const BELTS = ['white', 'yellow', 'orange', 'green', 'blue', 'purple', 'brown', 'black'] as const;
export type Belt = (typeof BELTS)[number];

export interface Rank {
  rank: number;
  belt: Belt;
  /** XP gained since this rank started, and needed for the next one. */
  into: number;
  span: number;
}

/** A new belt every two ranks. For black, rank 15 is not enough: see rankIn. */
export function rankOf(xp: number): Rank {
  let rank = 1;
  while (xp >= xpForRank(rank + 1)) rank++;
  const belt = BELTS[Math.min(BELTS.length - 1, Math.floor((rank - 1) / 2))]!;
  return { rank, belt, into: xp - xpForRank(rank), span: xpForRank(rank + 1) - xpForRank(rank) };
}

/** Different days of practice that the black belt asks for, besides its rank. */
export const BLACK_BELT_DAYS = 10;

/**
 * Days with something that brings old commands back: a review passed, kata, or that day's puzzle.
 * A puzzle of an older date played later does not count, or ten of them in one evening would do.
 */
export function practiceDays(save: SaveData): number {
  const days = new Set([...save.growth.reviews.map((r) => r.slice(r.lastIndexOf('|') + 1)), ...Object.keys(save.growth.kata)]);
  for (const r of save.records) if (r.completed && r.mode?.kind === 'daily' && playedOnDay(r)) days.add(r.mode.date);
  return days.size;
}

/**
 * The player's rank and belt. The rank comes from XP alone, and so did the belt until stage 108. Levels and
 * tasks alone then reached the black belt, which should mean that the commands stayed. Whoever has it keeps
 * it: `achieved` has held "black-belt" since the first black belt, and nothing is ever taken out of it.
 */
export function rankIn(save: SaveData, main: readonly LevelInfo[], tasks: readonly LevelInfo[]): Rank {
  const r = rankOf(xpOf(save, main, tasks).total);
  if (save.growth.achieved.includes('black-belt')) return { ...r, belt: 'black' };
  return r.belt === 'black' && practiceDays(save) < BLACK_BELT_DAYS ? { ...r, belt: 'brown' } : r;
}

/** Mastery 0 to 5 for a number of good uses. */
export function masteryFor(uses: number): number {
  return MASTERY_STEPS.filter((n) => uses >= n).length;
}

export function masteryOf(save: SaveData, command: string): { level: number; uses: number; next: number | null } {
  const uses = save.growth.uses[command]?.length ?? 0;
  const level = masteryFor(uses);
  return { level, uses, next: level < MAX_MASTERY ? MASTERY_STEPS[level]! : null };
}

/** Dojo areas: the skill tree, by command family. */
export const AREAS = [
  { id: 'garden', commands: ['h', 'j', 'k', 'l', 'w', 'b', 'e', 'W', 'B', 'E', '0', '^', '$'] },
  { id: 'bridge', commands: ['f', 'F', 't', 'T', ';', ',', 'count', 'gg', 'G', '{', '}', '%', '/', 'n', '*', '#'] },
  { id: 'tower', commands: ['i', 'a', 'A', 'I', 'o', 'O', 'x', 'r', 'u', 'dd', 'd', 'c', 'y', 'yy', 'p', 'P', '.', 'D', 'C', 'J', '~', ':s', ':%s', 'q', '@', 'v', 'V'] },
  { id: 'pool', commands: ['iw', 'aw', 'i"', 'i(', 'i{', 'i[', 'ip'] },
  // Chapters 15 and later. Apart from the four above, so that nobody's percentage went down.
  { id: 'lookout', commands: ["'", '?', 'N', 'ge', '+', '-', '|', '<C-d>', '<C-u>', '<C-o>', '<C-i>', 'gd', 'g;'] },
  { id: 'forge', commands: ['>>', '<<', '>', '<', 'gU', 'guu', 'S', 'gn', 'a"', "i'", 'i`', 'a(', 'a[', 'ap', 'i<', 'X', 's', 'Y', 'g~', 'g~~', '<C-r>', '<C-a>', '<C-x>', 'it', 'at', '==', '=', 'gi', 'i<C-u>'] },
  { id: 'library', commands: ['m', '"', ':g', ':v', ':norm', ':sort', '@@', '@:', '<C-v>', '<C-r>0', '<C-r>"', ':%s///c', ":'<,'>s", ":'<,'>sort", '"+', '<C-r>+', 'gv'] },
] as const;

/** An area's progress: total mastery over the most it could have (0 to 1). */
export function areaProgress(save: SaveData, area: (typeof AREAS)[number]): number {
  const got = area.commands.reduce((n, c) => n + masteryOf(save, c).level, 0);
  return got / (area.commands.length * MAX_MASTERY);
}

/** What one finished play changed, for the result screen. */
export interface GrowthChange {
  xp: number;
  rankBefore: number;
  rankAfter: number;
  beltChanged: boolean;
  /** Commands whose mastery went up, with the new level. */
  mastery: { command: string; level: number }[];
}

export function growthChange(before: SaveData, after: SaveData, main: readonly LevelInfo[], tasks: readonly LevelInfo[]): GrowthChange {
  const xb = xpOf(before, main, tasks).total;
  const xa = xpOf(after, main, tasks).total;
  const rb = rankIn(before, main, tasks);
  const ra = rankIn(after, main, tasks);
  const mastery: GrowthChange['mastery'] = [];
  for (const c of Object.keys(after.growth.uses)) {
    const lb = masteryOf(before, c).level;
    const la = masteryOf(after, c).level;
    if (la > lb) mastery.push({ command: c, level: la });
  }
  return { xp: xa - xb, rankBefore: rb.rank, rankAfter: ra.rank, beltChanged: rb.belt !== ra.belt, mastery };
}

/** Cosmetic rewards. They never change scoring or open levels. */
export const REWARDS = {
  gi: [
    { id: 'indigo', rank: 1 },
    { id: 'crimson', rank: 3 },
    { id: 'forest', rank: 5 },
    { id: 'sky', rank: 7 },
    { id: 'violet', rank: 9 },
    { id: 'gold', rank: 12 },
    { id: 'ink', rank: 15 },
  ],
  dojo: [
    { id: 'night', rank: 1 },
    { id: 'dawn', rank: 4 },
    { id: 'bamboo', rank: 8 },
    { id: 'snow', rank: 11 },
  ],
  cursor: [
    { id: 'classic', rank: 1 },
    { id: 'jade', rank: 6 },
    { id: 'ember', rank: 10 },
  ],
} as const;
export type RewardKind = keyof typeof REWARDS;

export function isRewardOpen(kind: RewardKind, id: string, rank: number): boolean {
  const r = (REWARDS[kind] as readonly { id: string; rank: number }[]).find((x) => x.id === id);
  return !!r && rank >= r.rank;
}

/** The look to show: a choice that is not open at this rank (for example after importing older progress) falls back to the first one. */
export function effectiveLook<L extends Record<RewardKind, string>>(look: L, rank: number): L {
  const out = { ...look };
  for (const kind of Object.keys(REWARDS) as RewardKind[]) {
    if (!isRewardOpen(kind, look[kind], rank)) out[kind] = REWARDS[kind][0].id as L[RewardKind];
  }
  return out;
}
