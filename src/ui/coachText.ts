import type { CoachTip, WhyCode } from '../core/coach';
import { splitCommands } from '../core/commands';
import type { Key, Level } from '../core/types';
import { pageStrings } from '../i18n/pages';

/** Situations that explain how a command behaves, worth adding even next to a missed command. */
const BEHAVIOR: readonly WhyCode[] = ['sticky', 'wrapW'];

/**
 * With a number, `G` goes to that line and `|` to that column: there is nothing to say about repeating a
 * command, nor that `G` goes to the last line (stage 111).
 */
function missedNames(tip: CoachTip, level?: Level): readonly string[] {
  const missed = 'missed' in tip ? tip.missed : [];
  if (!level || !missed.includes('count')) return missed;
  const counted = splitCommands(level.recommended.keys).filter((c) => c.parts.includes('count'));
  const byLine = counted.some((c) => c.parts.includes('G'));
  const repeats = counted.some((c) => !c.parts.includes('G') && !c.parts.includes('|'));
  return missed.flatMap((c) => (c === 'G' && byLine ? ['9G'] : c === 'count' && !repeats ? (byLine && !missed.includes('G') ? ['9G'] : []) : [c]));
}

/**
 * The second coach line: the technique the player missed and what it does. Without a
 * missed command, the general reason for the better path.
 */
export function coachWhy(tip: CoachTip, levelReason: string, level?: Level): string {
  const missed = missedNames(tip, level);
  const general = tip.kind === 'segment' || tip.kind === 'habit' || tip.kind === 'editLine' ? pageStrings.coach.why[tip.why] : levelReason;
  if (missed.length === 0) return general;
  const behavior = (tip.kind === 'segment' || tip.kind === 'habit') && BEHAVIOR.includes(tip.why) ? ' ' + general : '';
  return pageStrings.coach.missed(missed) + behavior;
}

/**
 * The third line: when to reach for the command the player did without. The one the tip names, else the
 * one this level teaches, if the recommended way needs it.
 */
export function coachNext(tip: CoachTip, level: Level, played: readonly Key[]): string | null {
  const { when, next } = pageStrings.coach;
  const used = new Set(splitCommands(played).flatMap((c) => c.parts));
  const needed = new Set(splitCommands(level.recommended.keys).flatMap((c) => c.parts));
  const taught = level.newCommands.map((c) => c.keys).filter((c) => needed.has(c) && !used.has(c));
  const missed = missedNames(tip, level);
  const name = [...taught.filter((c) => missed.includes(c)), ...missed, ...taught].find((c) => when[c]);
  return name ? next(name, when[name]!) : null;
}
