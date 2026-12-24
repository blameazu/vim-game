import { ROUNDS_PER_TEXT, mastery, msTargetOf, type EndlessData } from '../../core/endless';
import { DAILY_ROUNDS } from '../../core/endlessDaily';
import { spots } from '../../core/endlessReach';
import type { PrefetchJob } from '../../core/endlessWorker';
import { applyMotion, initialCursor, type MotionCommand, type MotionName } from '../../core/motions';
import { FINDS, MOTIONS } from '../../core/solver';
import { LONG_TEXTS } from '../../levels/endlessTexts';
import { TEXTS, firstSpot } from './nextRound';
import type { Daily, Playing } from './shared';

/**
 * The searches the next round will likely need (stage 78), most likely first: from where this round ends, for
 * each move from there (weakest first), and every text from its start. A helper does them while the player plays.
 */
export function searchesAhead(playing: Playing, d: EndlessData, moves: string[], pinned: string | null, daily: Daily | null, own: readonly (readonly string[])[] | null = null): PrefetchJob[] | null {
  if (daily) return [{ kind: 'daily', date: daily.date, upto: DAILY_ROUNDS }];
  if (playing.round.target) return null;
  const { text, goal } = playing.round;
  const here: PrefetchJob[] = [{ kind: 'reach', job: { text, from: goal, allowed: moves } }];
  const weak = (c: string) => mastery(d.skills[c], msTargetOf(d, c)) - (c === pinned ? 2 : 0);
  const tied = (first: MotionCommand): PrefetchJob[] => {
    const to = applyMotion(text, initialCursor(goal), first);
    return to.line !== goal.line || to.ch !== goal.ch ? [{ kind: 'reach', job: { text, from: goal, allowed: moves, first } }] : [];
  };
  const byWeak = [...moves].sort((a, b) => weak(a) - weak(b));
  // A move with no round from here is tried with the path that begins with it.
  for (const c of byWeak) if (MOTIONS.some((x) => x === c)) here.push(...tied({ motion: c as MotionName }));
  // f F t T try a few letters of the line: every letter, for the two weakest of them.
  const chars = [...new Set(text[goal.line] ?? '')];
  const finds = byWeak.filter((c) => FINDS.some((f) => f === c));
  const findJobs = (list: string[]) => list.flatMap((c) => chars.flatMap((char) => tied({ motion: c as MotionName, char })));
  // On the player's own text (stage 104), the next text is one of theirs.
  const starts: PrefetchJob[] = (own ?? [...TEXTS, ...LONG_TEXTS]).map((t) => ({ kind: 'reach', job: { text: t, from: firstSpot(t), allowed: moves } }));
  // Other places on this text, where a move that does not suit this start is tried next.
  const others: PrefetchJob[] = spots(text).map((from) => ({ kind: 'reach', job: { text, from, allowed: moves } }));
  // The text changes after a few rounds: then a new text's start comes first.
  const soon = [...here, ...findJobs(finds.slice(0, 2))];
  const later = [...others, ...findJobs(finds.slice(2))];
  // With one or two cores the helper shares the player's core and slows typing: only the search from here
  // and the three weakest moves' paths from here, mostly done while the player looks at the new round.
  const light = (navigator.hardwareConcurrency || 4) <= 2;
  const change = playing.onText + 1 >= ROUNDS_PER_TEXT;
  return light ? here.slice(0, 4) : change ? [...starts, ...soon, ...later] : [...soon, ...starts, ...later];
}
