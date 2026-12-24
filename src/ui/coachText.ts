import type { CoachTip, WhyCode } from '../core/coach';
import { splitCommands } from '../core/commands';
import type { Key, Level } from '../core/types';
import { pageStrings } from '../i18n/pages';

/** Situations that explain how a command behaves, worth adding even next to a missed command. */
const BEHAVIOR: readonly WhyCode[] = ['sticky', 'wrapW'];

/**
 * The second coach line: the technique the player missed and what it does. Without a
 * missed command, the general reason for the better path.
 */
export function coachWhy(tip: CoachTip, levelReason: string): string {
  const missed = 'missed' in tip ? tip.missed : [];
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
  const missed = 'missed' in tip ? tip.missed : [];
  const name = [...taught.filter((c) => missed.includes(c)), ...missed, ...taught].find((c) => when[c]);
  return name ? next(name, when[name]!) : null;
}
