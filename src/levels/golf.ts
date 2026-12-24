import type { MoveLevel } from '../core/types';
import type { solveShortest } from '../core/solver';
import { isDate, pickForDay } from '../core/daily';
import { KATA_SETS, pickTargets } from './kata';
import { GOLF_POOL } from './golfPool';

/**
 * Daily shortest (stage 11): one movement puzzle a day, the same for everyone.
 * Five targets in order; the solver has proven the shortest path ahead of time
 * (scripts/golf-pool.ts), and the player is told its length before starting.
 */

export const GOLF_TARGETS = 5;
/** Opens with the big-jumps kata, after chapter 4. */
export const GOLF_AFTER = 'jump-challenge';
/** The big-jumps kata commands: no `/` or `n`, so the shortest path can be proven. */
export const GOLF_ALLOWED: readonly string[] = KATA_SETS.find((s) => s.id === 'jumps')!.allowed;
/** Golf seeds live apart from kata seeds, so a daily puzzle is never a kata round. */
const SEED_BASE = 100_000;
const ORDER_SEED = 5_120_2026;

export const GOLF_SEEDS: readonly number[] = Object.keys(GOLF_POOL)
  .map(Number)
  .sort((a, b) => a - b);

export const golfId = (date: string) => `golf-${date}`;

/** The pool seed for a UTC date. */
export const golfSeedFor = (date: string): number => pickForDay(GOLF_SEEDS, ORDER_SEED, date);

/** The puzzle for a pool seed. `solve` finds the path instead of using the stored one (slow; for the pool script). */
export function makeGolf(date: string, seed: number, opts: { solve?: typeof solveShortest } = {}): MoveLevel {
  const { text, start, goals } = pickTargets(SEED_BASE + seed, GOLF_TARGETS);
  const allowed = [...GOLF_ALLOWED];
  const stored = opts.solve ? undefined : GOLF_POOL[seed];
  const best = stored !== undefined ? { keys: stored.split(' '), proven: true } : opts.solve?.(text, start, goals, allowed);
  if (!best) throw new Error(`No stored path for seed ${seed}.`);
  const n = best.keys.length;
  return {
    kind: 'move',
    id: golfId(date),
    version: 1,
    chapter: 4,
    title: { en: `Daily shortest ${date}`, 'zh-TW': `每日最短 ${date}` },
    intro: [
      {
        en: `Reach the five targets in order. The shortest path is ${n} keys; the solver has proven nothing shorter exists.`,
        'zh-TW': `照順序走到五個目標。最短走法是 ${n} 鍵，電腦算過，沒有更短的。`,
      },
      { en: 'Try as often as you like today. Your fewest keys count.', 'zh-TW': '今天可以一直重來，算你最少的那一次。' },
    ],
    newCommands: [],
    text: [...text],
    start,
    goals,
    allowed,
    recommended: {
      keys: best.keys,
      reason: { en: 'This is the proven shortest path for these targets.', 'zh-TW': '這是電腦算過、確定最短的走法。' },
    },
    best: { keys: best.keys, proven: best.proven },
    unlockAfter: GOLF_AFTER,
    hints: [
      { en: 'Before moving, look at all five targets and the commands that reach each in one go.', 'zh-TW': '先看完五個目標，想想每一個用哪個指令能一次到達。' },
      { en: `The shortest path starts with \`${best.keys[0]}\`.`, 'zh-TW': `最短走法的第一鍵是 \`${best.keys[0]}\`。` },
    ],
  };
}

const cache = new Map<string, MoveLevel>();

/** The puzzle of a date. The same date always gives the same object (the game screen compares level objects). */
export function golfForDate(date: string): MoveLevel {
  const hit = cache.get(date);
  if (hit) return hit;
  const level = makeGolf(date, golfSeedFor(date));
  cache.set(date, level);
  return level;
}

const ID = /^golf-(\d{4}-\d{2}-\d{2})$/;

/** The date of a daily shortest level id, or null (also for a date that does not exist). */
export function golfDate(id: string): string | null {
  const date = ID.exec(id)?.[1];
  return date && isDate(date) ? date : null;
}

export function golfFromId(id: string): MoveLevel | undefined {
  const date = golfDate(id);
  return date ? golfForDate(date) : undefined;
}
