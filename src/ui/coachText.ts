import { asCode } from '../core/codeText';
import type { CoachTip, WhyCode } from '../core/coach';
import { splitCommands } from '../core/commands';
import { insteadOf, type Instead } from '../core/instead';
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

/** The commands this level teaches that the recommended way needs and the player did without. */
function untried(level: Level, played: readonly Key[]): string[] {
  const used = new Set(splitCommands(played).flatMap((c) => c.parts));
  const needed = new Set(splitCommands(level.recommended.keys).flatMap((c) => c.parts));
  return level.newCommands.map((c) => c.keys).filter((c) => needed.has(c) && !used.has(c));
}

/**
 * What the player pressed that is easily mixed up with a command of the recommended way (stage 126). It says how the
 * two differ, instead of only what the missed one does. Null when the tip is about something else.
 */
export function coachInstead(tip: CoachTip, level: Level, played: readonly Key[]): Instead | null {
  if (!('missed' in tip)) return null;
  const found = insteadOf(level, played, [...untried(level, played), ...tip.missed]);
  // A habit names one thing to change: do not talk about another one.
  return found && (tip.kind !== 'habit' || tip.missed.includes(found.better)) ? found : null;
}

export const insteadText = ({ id, mine, better }: Instead): string => pageStrings.coach.instead[id](mine.map((m) => asCode(m)).join(' '), asCode(better));

/**
 * The third line: when to reach for the command the player did without. The one the tip names, else the
 * one this level teaches, if the recommended way needs it. `first` is the one the line above compared.
 */
export function coachNext(tip: CoachTip, level: Level, played: readonly Key[], first?: string): string | null {
  const { when, next } = pageStrings.coach;
  const taught = untried(level, played);
  const missed = missedNames(tip, level);
  // A command this level teaches comes before a comparison of older ones.
  const compared = first ? [first] : [];
  const lesson = taught.filter((c) => missed.includes(c));
  const name = [...compared.filter((c) => taught.includes(c)), ...lesson, ...compared, ...missed, ...taught].find((c) => when[c]);
  return name ? next(name, when[name]!) : null;
}
