import {
  SET_ROUNDS,
  accuracyOf,
  addRound,
  addToSession,
  adjustDifficulty,
  celebratePace,
  finishSet,
  kpmOf,
  paceToday,
  retryFocus,
  setStats,
  type Difficulty,
  type EndlessData,
  type Round,
  type SessionStats,
} from '../../core/endless';
import { DAILY_ROUNDS, recordDaily, type DailySetResult } from '../../core/endlessDaily';
import { measure, setAdvice, timingOf, type PaceKind, type RoundTiming } from '../../core/endlessPace';
import type { Key } from '../../core/types';
import { editsOf, movesOf, type Drill } from './nextRound';
import type { Daily, DailyEnd, Feedback, Mode, Practice } from './shared';
import type { SetResult } from './SetEnd';

/** What a finished round changes. No React, no sound and nothing stored here: the screen does what this says. */

/** How full the closing sound of a set is, like the stars of a level. */
export const starsOf = (accuracy: number): number => (accuracy >= 0.95 ? 3 : accuracy >= 0.75 ? 2 : 1);

export interface RoundPlayed {
  round: Round;
  /** Its keys, and when each was pressed: ms after the round appeared. */
  keys: Key[];
  times: number[];
  used: number;
  ms: number;
}

/** What the screen knows when the round ends. */
export interface Before {
  data: EndlessData;
  today: string;
  mode: Mode;
  session: SessionStats;
  difficulty: Difficulty;
  daily: Daily | null;
  drill: Drill | null;
  pinned: string | null;
  practice: Practice | null;
  /** The move this round asked for again. */
  retried: string | null;
  /** Where the set began, and the speed of its rounds so far. */
  set: { stats: SessionStats; mastery: Record<string, number>; speeds?: Record<string, number> };
  timings: readonly RoundTiming[];
  /** Commands the main path has taught so far (stage 87). */
  learned?: ReadonlySet<string>;
  /** Rounds on the player's own text (stage 104): no best set. */
  own?: boolean;
  /** Pace tips the set ends of this visit gave already (stage 144). */
  tipsGiven?: readonly PaceKind[];
}

export type Sound = { kind: 'fanfare' } | { kind: 'clear'; stars: number } | { kind: 'hit'; step: number } | { kind: 'reached' } | { kind: 'gotIt' };

export interface After {
  data: EndlessData;
  session: SessionStats;
  difficulty: Difficulty;
  daily: Daily | null;
  practice: Practice | null;
  timings: readonly RoundTiming[];
  feedback: Feedback;
  /** The move the next round asks for. */
  retry: string | null;
  /** A move that opened. */
  opened: string | null;
  /** Today's pace goal, when it was just beaten. */
  paceBeat: number | null;
  dailyEnd: DailyEnd | null;
  setEnd: SetResult | null;
  sounds: Sound[];
}

export function endRound({ round, keys, times, used, ms }: RoundPlayed, before: Before): After {
  const { today, mode, drill } = before;
  const track = round.target ? 'edit' : 'move';
  const perfect = used <= round.best.length;
  const sounds: Sound[] = [];
  const result = { used, keys, ms };

  const timing = timingOf(times);
  const timings = timing && mode === 'endless' ? [...before.timings, timing] : before.timings;
  let practice = before.practice;
  let practiced: Feedback['practice'];
  if (practice) {
    const now = timing ? measure(practice.kind, timing) : null;
    const left = practice.left - 1;
    if (now !== null) practiced = { kind: practice.kind, now: Math.round(now), before: practice.before, left };
    practice = left > 0 ? { ...practice, left } : null;
  }

  const { data: added, opened } = addRound(before.data, round, result, today, before.learned);
  // Today's pace goal: celebrated the first time it is beaten today.
  const paced = celebratePace(added, today, track);
  let data = paced.data;
  if (paced.first) sounds.push({ kind: 'fanfare' });
  const paceBeat = paced.first ? paceToday(data, today, track).goal : null;

  const session = addToSession(before.session, round, result);
  // The end of a set has its own sound, longer than a target's.
  let over = false;

  // The daily set: the round is marked; after the last one, its result is kept.
  let daily = before.daily;
  let dailyEnd: DailyEnd | null = null;
  if (daily) {
    const marks = [...daily.marks, perfect];
    daily = { ...daily, marks };
    if (marks.length >= DAILY_ROUNDS) {
      const r: DailySetResult = { kpm: kpmOf(session), ms: Math.round(session.ms), perfect: session.perfect };
      const rec = recordDaily(data, daily.date, r);
      data = rec.data;
      dailyEnd = { date: daily.date, result: r, marks, before: rec.before, better: rec.better, ...(daily.vs ? { vs: daily.vs } : {}) };
      sounds.push((daily.vs && r.kpm > daily.vs) || (rec.before && rec.better) ? { kind: 'fanfare' } : { kind: 'clear', stars: starsOf(accuracyOf(session)) });
      over = true;
    }
  }

  // A set ends in endless mode: a summary, and a new best set is kept.
  let setEnd: SetResult | null = null;
  if (mode === 'endless') {
    const set = setStats(before.set.stats, session);
    if (set.rounds >= SET_ROUNDS) {
      const { data: kept, summary } = finishSet(data, track, set, before.set.mastery, before.own, { ...(before.set.speeds ? { speeds: before.set.speeds } : {}), today });
      data = kept;
      // One line per thing (stage 144): not "most improved: e" and "work on e" together.
      const said = [summary.improved?.command, summary.faster?.command];
      const weakest = summary.weakest && !said.includes(summary.weakest) ? summary.weakest : null;
      let advice = setAdvice(summary.accuracy, weakest, timings, track);
      // A pace tip already given in this visit is not given at every set end again: it is read once, then skipped.
      if (advice && advice.kind !== 'weakest' && before.tipsGiven?.includes(advice.kind)) advice = weakest ? { kind: 'weakest', command: weakest } : null;
      setEnd = { ...summary, advice };
      sounds.push(summary.record && summary.best > 0 ? { kind: 'fanfare' } : { kind: 'clear', stars: starsOf(summary.accuracy / 100) });
      over = true;
    }
  }

  // The note rises with the perfect streak. The move that went wrong just before and is right now has its own.
  if (!over) sounds.push(!perfect ? { kind: 'reached' } : before.retried ? { kind: 'gotIt' } : { kind: 'hit', step: Math.max(0, session.streak - 1) });
  if (opened) sounds.push({ kind: 'fanfare' });
  // Not when a move is pinned: the next round asks for that one anyway.
  const retry = before.pinned || daily ? null : retryFocus(round, keys, round.target ? editsOf(data, drill) : movesOf(data, drill), before.retried);
  const feedback: Feedback = { edit: !!round.target, used, best: round.best.join(''), bestLength: round.best.length, retry, ...(round.choice ? { choice: round.focus } : {}), ...(practiced ? { practice: practiced } : {}) };
  return { data, session, difficulty: adjustDifficulty(before.difficulty, perfect), daily, practice, timings, feedback, retry, opened, paceBeat, dailyEnd, setEnd, sounds };
}
