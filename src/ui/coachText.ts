import type { CoachTip, WhyCode } from '../core/coach';
import { strings } from '../i18n';

/** Situations that explain how a command behaves, worth adding even next to a missed command. */
const BEHAVIOR: readonly WhyCode[] = ['sticky', 'wrapW'];

/**
 * The second coach line: the technique the player missed and what it does. Without a
 * missed command, the general reason for the better path.
 */
export function coachWhy(tip: CoachTip, levelReason: string): string {
  const missed = 'missed' in tip ? tip.missed : [];
  const general = tip.kind === 'segment' || tip.kind === 'habit' || tip.kind === 'editLine' ? strings.coach.why[tip.why] : levelReason;
  if (missed.length === 0) return general;
  const behavior = (tip.kind === 'segment' || tip.kind === 'habit') && BEHAVIOR.includes(tip.why) ? ' ' + general : '';
  return strings.coach.missed(missed) + behavior;
}

