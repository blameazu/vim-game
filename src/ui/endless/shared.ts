import { strings } from '../../i18n';
import type { DailySetResult } from '../../core/endlessDaily';
import type { EndlessModeName, Round } from '../../core/endless';
import type { PaceKind } from '../../core/endlessPace';

/** What the parts of endless practice share. */
export const t = strings.endless;

/** Seconds for a time per key: two places under a second, where the gains are (0.42), one above (1.3). */
export const secs = (ms: number) => (ms < 995 ? (ms / 1000).toFixed(2) : (ms / 1000).toFixed(1));

/** How a command is written on the screen. */
export const label = (c: string) => (c === 'count' ? '1-9' : c);

/** Buttons next to the editor must not take focus away from it. */
export const keepFocus = (e: React.MouseEvent) => e.preventDefault();

/** Endless, the 60 s sprint, or the daily set. */
export type Mode = EndlessModeName | 'daily';

export interface DailyEnd {
  date: string;
  result: DailySetResult;
  marks: boolean[];
  before: DailySetResult | null;
  better: boolean;
  vs?: number;
}

export interface Playing {
  round: Round;
  /** Counts rounds on the current text. */
  onText: number;
  /** Which texts the round is on: long ones (more than a screen) for half-screen moves. */
  long: boolean;
  textIndex: number;
  /** Texts used lately (long ones as 1000 + index), so three sets in a row do not keep coming back to a few (stage 101). */
  recent?: readonly number[];
  /** Remounts the editor. */
  id: number;
  shownAt: number;
}

export interface Feedback {
  edit: boolean;
  used: number;
  best: string;
  bestLength: number;
  /** A choice round (stage 141): the command of the fewest-keys way. */
  choice?: string;
  /** The move the next round asks for because this one missed it. */
  retry: string | null;
  /** A practice round after the set's advice (stage 70): its number, the set's, and rounds left. */
  practice?: { kind: PaceKind; now: number; before: number; left: number };
}

/** Practice after the set's advice: what it is about, the set's number, rounds left. */
export interface Practice {
  kind: PaceKind;
  before: number;
  left: number;
}

/** The daily set being played: its date, a friend's speed, and each finished round (shortest or not). */
export interface Daily {
  date: string;
  vs?: number;
  marks: boolean[];
}

export interface SprintResult {
  kpm: number;
  rounds: number;
  acc: number;
  streak: number;
  best: boolean;
}
