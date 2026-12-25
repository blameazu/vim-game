/**
 * Speed over weeks in endless practice (stage 125), as the profile shows it.
 *
 * Each week keeps, per command, the sum of its rounds' ms per key and how many rounds. Two weeks are compared on
 * the commands practiced in both only, and the weeks are chained: a move opened later, slow at first, joins the
 * comparison from its second week on and does not make the player look slower.
 */
import type { EndlessData, Track, WeekMoves } from './endlessData';
import { WEEKS } from './endlessData';

/** A round slower than this per key (the player looked away) counts as this, so one pause does not spoil a week. */
const MAX_MS_PER_KEY = 4000;
/** Rounds a command needs in a week to be compared. */
const MIN_ROUNDS = 2;
/** Commands two weeks must share for their comparison to count; with fewer the week carries the last value. */
const MIN_SHARED = 3;
/** Rounds a week needs to be shown at all. */
export const WEEK_MIN_ROUNDS = 10;

const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const key = (track: Track) => (track === 'edit' ? 'e' : 'm');

/** The Monday (UTC date) of a date's week. */
export function weekOf(date: string): string {
  const t = Date.parse(`${date}T00:00:00Z`);
  const day = new Date(t).getUTCDay();
  return new Date(t - ((day + 6) % 7) * 86_400_000).toISOString().slice(0, 10);
}

/** The weeks with one round more: `uses` were practiced at `msPerKey`. */
export function recordWeek(weeks: EndlessData['weeks'], date: string, track: Track, uses: readonly string[], msPerKey: number): EndlessData['weeks'] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) return weeks;
  const week = weekOf(date);
  const k = key(track);
  const t = Math.round(Math.min(MAX_MS_PER_KEY, Math.max(0, msPerKey)));
  const was = weeks[week]?.[k] ?? {};
  const now: WeekMoves = { ...was };
  for (const c of new Set(uses)) now[c] = [(was[c]?.[0] ?? 0) + t, (was[c]?.[1] ?? 0) + 1];
  const next = { ...weeks, [week]: { ...weeks[week], [k]: now } };
  const list = Object.keys(next).sort();
  if (list.length <= WEEKS) return next;
  for (const w of list.slice(0, list.length - WEEKS)) delete next[w];
  return next;
}

export interface WeekPoint {
  /** The Monday. */
  week: string;
  rounds: number;
  /** Speed on the same moves against the first week shown: 1.2 is a fifth faster. */
  speed: number;
  /** False when this week shared too few moves with the one before: the speed is carried over. */
  compared: boolean;
}

export interface SpeedTrend {
  points: WeekPoint[];
  /** The last point's speed against the first, in percent (negative: slower); null with fewer than two weeks. */
  change: number | null;
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};

/**
 * Weeks with enough rounds, oldest first, each with its speed on the same moves as the weeks before.
 * Weeks after `today` come from a clock that was ahead: as the last point they would be the answer for months.
 */
export function speedTrend(d: EndlessData, track: Track, today = '9999-12-31'): SpeedTrend {
  const k = key(track);
  const weeks = Object.keys(d.weeks)
    .filter((week) => week <= today)
    .sort()
    .flatMap((week) => {
      const w = d.weeks[week]?.[k];
      if (!w) return [];
      // Rounds from the day log: a round counts once however many moves it used.
      const rounds = [0, 1, 2, 3, 4, 5, 6].reduce((n, i) => n + (d.log[addDays(week, i)]?.[k]?.r ?? 0), 0);
      return rounds >= WEEK_MIN_ROUNDS ? [{ week, w, rounds }] : [];
    });
  const points: WeekPoint[] = [];
  let speed = 1;
  weeks.forEach((x, i) => {
    let compared = i === 0;
    if (i > 0) {
      const before = weeks[i - 1]!.w;
      const ratios = Object.entries(x.w).flatMap(([c, [t, n]]) => {
        const b = before[c];
        return b && n >= MIN_ROUNDS && b[1] >= MIN_ROUNDS ? [b[0] / b[1] / (t / n)] : [];
      });
      if (ratios.length >= MIN_SHARED) {
        speed *= median(ratios);
        compared = true;
      }
    }
    points.push({ week: x.week, rounds: x.rounds, speed, compared });
  });
  return { points, change: points.length >= 2 ? Math.round((points.at(-1)!.speed - 1) * 100) : null };
}
