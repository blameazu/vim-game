/**
 * A simulation of players in endless practice (stage 58), to check that it teaches:
 * weak moves get practice, moves open at a fair pace, the daily speed goal stays
 * reachable, and round length settles. Not used by the game; see scripts/endless-sim.ts.
 */
import type { Key, Pos } from './types';
import { solveShortest } from './solver';
import { makeEditRound } from './endlessEdit';
import {
  LENGTH_BANDS,
  ROUNDS_PER_TEXT,
  addRound,
  adjustDifficulty,
  celebratePace,
  emptyEndless,
  makeRound,
  needsLongText,
  openCommands,
  paceGoal,
  paceToday,
  pickFocus,
  retryFocus,
  skillView,
  startDifficulty,
  openEdits,
  type EditSkill,
  type Track,
  type EndlessData,
  type Round,
} from './endless';
import { rng, KATA_TEXTS } from '../levels/kata';
import { SET_ROUNDS } from './endless';
import { setAdvice, timingOf, type PaceKind, type RoundTiming } from './endlessPace';
import { LONG_TEXTS, MORE_TEXTS } from '../levels/endlessTexts';

const TEXTS = [...KATA_TEXTS, ...MORE_TEXTS];

export interface Profile {
  name: string;
  /** Time to see where to go before the first key, ms. */
  think: number;
  /** Per key, ms, at first and at best. */
  key: number;
  keyBest: number;
  /** Chance of finding the shortest path with a new move, and how fast that grows per round practiced. */
  find: number;
  learn: number;
  /** A move the player never uses (they take another way). */
  avoids?: string;
  /** Rounds a day, or minutes a day (rounds stop when the time is up). */
  rounds?: number;
  minutes?: number;
  /** Chance of stopping between two keys, and for how long (ms) (stage 70). */
  pause?: number;
  pauseMs?: number;
}

export const PROFILES: readonly Profile[] = [
  { name: 'slow beginner', think: 3000, key: 450, keyBest: 250, find: 0.5, learn: 0.04, rounds: 30 },
  { name: 'fast typist', think: 700, key: 160, keyBest: 110, find: 0.65, learn: 0.06, rounds: 50 },
  { name: 'never uses e', think: 1000, key: 250, keyBest: 160, find: 0.6, learn: 0.05, avoids: 'e', rounds: 30 },
  { name: 'five minutes a day', think: 2500, key: 300, keyBest: 180, find: 0.55, learn: 0.05, minutes: 5 },
  // Stage 70: two more ways to be slow, for the advice at the end of a set.
  { name: 'stops mid-path', think: 900, key: 200, keyBest: 150, find: 0.6, learn: 0.05, rounds: 30, pause: 0.35, pauseMs: 1800 },
  { name: 'slow fingers', think: 800, key: 650, keyBest: 480, find: 0.6, learn: 0.05, rounds: 30 },
];

export interface DayReport {
  date: string;
  rounds: number;
  open: number;
  kpm: number;
  goal: number | null;
  beaten: boolean;
  /** Round length level changes within the day. */
  swings: number;
  /** Average level (0 to 3). */
  level: number;
}

export interface SimReport {
  profile: string;
  days: DayReport[];
  /** Rounds that asked for each move, and its mastery at the end. */
  asked: Record<string, number>;
  mastery: Record<string, number>;
  /** Day (from 1) each move opened. */
  openedOn: Record<string, number>;
  /** The advice at the end of each set of SET_ROUNDS rounds (stage 70): 'weakest', a pace kind, or null. */
  advice: ('weakest' | PaceKind | null)[];
  data: EndlessData;
}

const skillMastery = (d: EndlessData, track: Track) => Object.fromEntries((track === 'edit' ? openEdits(d) : openCommands(d)).map((c) => [c, skillView(d, c).mastery]));

const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** How the simulated player plays one round: the keys (as far as they matter) and the time. */
function play(p: Profile, round: Round, practiced: Record<string, number>, random: () => number, timeRandom: () => number): { used: number; keys?: Key[]; ms: number; times: number[] } {
  const best = round.best;
  let keys: Key[] | undefined;
  let used = best.length;
  if (p.avoids && round.uses.includes(p.avoids)) {
    // Another way, without that move.
    const alt = solveShortest(round.text, round.start, [round.goal], openWithout(round, p.avoids), { maxStates: 40_000 });
    keys = alt ? alt.keys : [...best, 'l', 'h'];
    used = keys.length;
  } else {
    // Each move on the path must be known; the chance grows with practice.
    const known = round.uses.every((c) => random() < Math.min(0.97, p.find + p.learn * (practiced[c] ?? 0)));
    if (!known) used = best.length + 1 + Math.floor(random() * 3);
  }
  const n = Object.values(practiced).reduce((a, b) => a + b, 0);
  const perKey = Math.max(p.keyBest, p.key - n * 0.4);
  const jitter = 0.8 + random() * 0.4;
  // When each key is pressed: its own random numbers, so the rounds above stay as they were.
  const times: number[] = [];
  let at = p.think * jitter * (0.7 + timeRandom() * 0.6);
  for (let i = 0; i < used; i++) {
    if (i > 0) at += perKey * jitter * (0.6 + timeRandom() * 0.8) + (p.pause && timeRandom() < p.pause ? (p.pauseMs ?? 0) : 0);
    times.push(Math.round(at));
  }
  const ms = p.pause ? at : (p.think + used * perKey) * jitter;
  return { used, ...(keys ? { keys } : {}), ms, times };
}

let lastAllowed: readonly string[] = [];
const openWithout = (_round: Round, avoid: string) => lastAllowed.filter((c) => c !== avoid);

/** Plays `days` days of movement rounds (or edit rounds, stage 65) the way the game picks them. */
export function simulate(p: Profile, days: number, seed = 1, start = '2026-12-01', track: Track = 'move'): SimReport {
  const random = rng(seed);
  const timeRandom = rng(seed * 31 + 7);
  let d = emptyEndless();
  const advice: SimReport['advice'] = [];
  let set = { timings: [] as RoundTiming[], best: 0, used: 0 };
  const endOfRound = (round: Round, r: { used: number; times: number[] }) => {
    const t = timingOf(r.times);
    if (t) set.timings.push(t);
    set.best += round.best.length;
    set.used += r.used;
  };
  const endOfSet = (rounds: number) => {
    if (rounds % SET_ROUNDS !== 0) return;
    const accuracy = Math.round((set.best / Math.max(1, set.used)) * 100);
    const weak = Object.entries(skillMastery(d, track)).sort((a, b) => a[1] - b[1])[0];
    const a = setAdvice(accuracy, weak && weak[1] < 1 ? weak[0] : null, set.timings, track);
    advice.push(a ? a.kind : null);
    set = { timings: [], best: 0, used: 0 };
  };
  const asked: Record<string, number> = {};
  const practiced: Record<string, number> = {};
  const openedOn: Record<string, number> = {};
  const out: DayReport[] = [];
  for (let day = 0; day < days; day++) {
    const date = addDays(start, day);
    let diff = startDifficulty();
    type Prev = { round: Round; onText: number; long: boolean; textIndex: number };
    let prev = null as Prev | null;
    let retry: string | null = null;
    let retried: string | null = null;
    let elapsed = 0;
    let swings = 0;
    let levels = 0;
    let rounds = 0;
    // A set is one sitting: a new day starts a new one.
    set = { timings: [], best: 0, used: 0 };
    for (;;) {
      if (p.rounds !== undefined && rounds >= p.rounds) break;
      if (p.minutes !== undefined && elapsed >= p.minutes * 60_000) break;
      if (track === 'edit') {
        const edits = openEdits(d);
        const first = (retry && (edits as string[]).includes(retry) ? retry : pickFocus(d, random, 'edit', date)) as EditSkill;
        let round: Round | null = null;
        for (const focus of [first, ...edits.filter((e) => e !== first)]) {
          const e = makeEditRound(TEXTS, focus, edits, openCommands(d), random);
          if (e) {
            round = { text: e.text, start: e.start, goal: e.at, target: e.target, best: e.best, uses: [e.skill], focus };
            break;
          }
        }
        asked[round!.focus] = (asked[round!.focus] ?? 0) + 1;
        const r = play({ ...p, avoids: undefined }, round!, practiced, random, timeRandom);
        practiced[round!.focus] = (practiced[round!.focus] ?? 0) + 1;
        const added = addRound(d, round!, r, date);
        d = celebratePace(added.data, date, 'edit').data;
        if (added.opened) openedOn[added.opened] = day + 1;
        const perfect = r.used <= round!.best.length;
        retry = !perfect && round!.focus !== retried ? round!.focus : null;
        retried = retry;
        elapsed += r.ms;
        rounds++;
        endOfRound(round!, r);
        endOfSet(rounds);
        continue;
      }
      const open = openCommands(d);
      lastAllowed = open;
      const focus: string = retry && open.includes(retry) ? retry : pickFocus(d, random, 'move', date);
      const long: boolean = needsLongText(focus, open) || (!!prev?.long && prev.onText + 1 < ROUNDS_PER_TEXT);
      const texts: readonly (readonly string[])[] = long ? LONG_TEXTS : TEXTS;
      const change: boolean = !prev || prev.long !== long || prev.onText + 1 >= ROUNDS_PER_TEXT;
      const textIndex: number = prev && !change ? prev.textIndex : Math.floor(random() * texts.length);
      const text: readonly string[] = texts[textIndex]!;
      const from: Pos = prev && !change ? prev.round.goal : { line: 0, ch: 0 };
      const round: Round = makeRound(text, from, open, focus, random, 5, LENGTH_BANDS[diff.level]) ?? makeRound(text, { line: 0, ch: 0 }, open, focus, random)!;
      asked[focus] = (asked[focus] ?? 0) + 1;
      const r = play(p, round, practiced, random, timeRandom);
      for (const c of round.uses) practiced[c] = (practiced[c] ?? 0) + 1;
      const added = addRound(d, round, r, date);
      d = celebratePace(added.data, date, 'move').data;
      if (added.opened) openedOn[added.opened] = day + 1;
      const perfect: boolean = r.used <= round.best.length;
      const next = adjustDifficulty(diff, perfect);
      if (next.level !== diff.level) swings++;
      diff = next;
      levels += diff.level;
      // Without the keys (a slip), the round's own move is the one missed.
      const missed: string | null = r.keys ? retryFocus(round, r.keys, open, retried) : !perfect && focus !== retried ? focus : null;
      retried = missed;
      retry = missed;
      elapsed += r.ms;
      rounds++;
      endOfRound(round, r);
      endOfSet(rounds);
      prev = { round, onText: change ? 0 : prev!.onText + 1, long, textIndex };
    }
    const today = paceToday(d, date, track);
    out.push({ date, rounds, open: track === 'edit' ? d.editOpen : d.open, kpm: today.kpm, goal: paceGoal(d, date, track), beaten: today.beaten, swings, level: rounds ? levels / rounds : 0 });
  }
  const masteryOf: Record<string, number> = {};
  for (const c of track === 'edit' ? openEdits(d) : openCommands(d)) masteryOf[c] = skillView(d, c).mastery;
  return { profile: p.name, days: out, asked, mastery: masteryOf, openedOn, advice, data: d };
}
