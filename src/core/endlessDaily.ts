import type { Pos } from './types';
import { LADDER, type DailySetResult, type EndlessData } from './endlessData';

export type { DailySetResult };
import { LENGTH_BANDS, SET_ROUNDS, makeRound, type Round } from './endless';
import { dayNumber } from './daily';
import { rng, KATA_TEXTS } from '../levels/kata';
import { MORE_TEXTS } from '../levels/endlessTexts';

/**
 * Today's set (stage 54): the same 25 movement rounds for everyone on a UTC day, so
 * friends can compare their speed. Only the first ten moves, which the early chapters
 * teach, so a friend who just arrived can play it too.
 */
export const DAILY_MOVES: readonly string[] = LADDER.slice(0, 10);
export const DAILY_ROUNDS = SET_ROUNDS;
/** Rounds on one text before the next. */
const PER_TEXT = 5;
const TEXTS = [...KATA_TEXTS, ...MORE_TEXTS];
/** Days of daily-set results kept. */
export const DAILY_SET_DAYS = 60;

const firstSpot = (text: readonly string[]): Pos => text.flatMap((l, line) => (l.trim() ? [{ line, ch: l.search(/\S/) }] : []))[0] ?? { line: 0, ch: 0 };

/** A fixed order of the moves for one cycle of ten rounds. */
function order(seed: number): string[] {
  const r = rng(seed);
  const list = [...DAILY_MOVES];
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [list[i], list[j]] = [list[j]!, list[i]!];
  }
  return list;
}

function textFor(day: number, block: number): number {
  const i = Math.floor(rng((day * 977 + block * 7919 + 54) >>> 0)() * TEXTS.length);
  return i;
}

/** Rounds are longer later in the set: a warm-up, then harder ones. */
export const dailyBand = (i: number) => LENGTH_BANDS[i < 8 ? 1 : i < 17 ? 2 : 3]!;

function build(date: string, i: number, prev: Round | undefined): Round {
  const day = dayNumber(date);
  const block = Math.floor(i / PER_TEXT);
  let textIndex = textFor(day, block);
  // Never the same text twice in a row.
  if (block > 0 && textIndex === textFor(day, block - 1)) textIndex = (textIndex + 1) % TEXTS.length;
  const text = TEXTS[textIndex]!;
  const start = i % PER_TEXT !== 0 && prev ? prev.goal : firstSpot(text);
  const first = order((day * 31 + Math.floor(i / DAILY_MOVES.length)) >>> 0)[i % DAILY_MOVES.length]!;
  const random = rng((day * 104729 + i * 7907 + 1) >>> 0);
  for (const focus of [first, ...DAILY_MOVES.filter((m) => m !== first)]) {
    const r = makeRound(text, start, DAILY_MOVES, focus, random, 5, dailyBand(i)) ?? makeRound(text, firstSpot(text), DAILY_MOVES, focus, random);
    if (r) return r;
  }
  // Every text has somewhere w goes; this is not reached.
  throw new Error('no daily round');
}

const cache = new Map<string, Round[]>();

/** Round i (from 0) of the set for a UTC date. Each round starts where the one before ended on the same text. */
export function dailyRound(date: string, i: number): Round {
  let list = cache.get(date);
  if (!list) {
    if (cache.size > 4) cache.clear();
    list = [];
    cache.set(date, list);
  }
  while (list.length <= i) list.push(build(date, list.length, list.at(-1)));
  return list[i]!;
}

/** Keeps the better result of a date; says whether it is the player's first or a better one. */
export function recordDaily(d: EndlessData, date: string, r: DailySetResult): { data: EndlessData; before: DailySetResult | null; better: boolean } {
  const before = d.dailySets[date] ?? null;
  const better = !before || r.kpm > before.kpm;
  if (!better) return { data: d, before, better };
  const entries = Object.entries({ ...d.dailySets, [date]: r })
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .slice(-DAILY_SET_DAYS);
  return { data: { ...d, dailySets: Object.fromEntries(entries) }, before, better };
}

export const clock = (ms: number) => {
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/**
 * Plain text to share a daily set: date, speed, time and which rounds were shortest
 * (■ shortest, □ longer, five a line), and a link that plays the same set against this speed.
 * Nothing personal and no keys pressed.
 */
export function dailyShareText(opts: { date: string; result: DailySetResult; marks: readonly boolean[]; url: string }): string {
  const { date, result, marks, url } = opts;
  const grid: string[] = [];
  for (let i = 0; i < marks.length; i += 5) grid.push(marks.slice(i, i + 5).map((m) => (m ? '■' : '□')).join(''));
  return [`Vim Path Coach · daily set ${date}`, `${result.kpm} keys/min · ${clock(result.ms)} · ${result.perfect}/${marks.length} shortest`, ...grid, `Beat it: ${url}${dailyPath(date, result.kpm)}`].join('\n');
}

/** The address of a daily set, relative to the site, with a speed to race. */
export const dailyPath = (date: string, vs?: number) => `endless/daily/${date}${vs ? `?vs=${vs}` : ''}`;
