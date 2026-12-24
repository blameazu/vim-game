import { wayOn, type WayOn } from '../core/wayOn';
import type { Key, Level } from '../core/types';
import { recordFrames, setupOf } from '../editor/engine';
import { keepingVimGlobals } from '../editor/vimSetup';

/** The last hint: the keys from where the player is. The hidden editor must leave the open one as it is. */
export function lastHint(level: Level, played: readonly Key[]): WayOn {
  const focused = document.activeElement as HTMLElement | null;
  try {
    return keepingVimGlobals(() => wayOn(level, played, (keys) => recordFrames(setupOf(level), keys)));
  } finally {
    if (focused !== document.activeElement) focused?.focus();
  }
}
