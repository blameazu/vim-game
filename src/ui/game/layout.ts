import type { Level } from '../../core/types';

/** Where the target text of a level stands. */

/** From this many lines on, the target text stands beside the editor instead of above it, if both fit. */
const BESIDE_LINES = 5;
const BESIDE_CHARS = 30;
/** From this many lines on, they stand closer together, so the mission is still on screen. */
const TALL_LINES = 14;
/** In a window this low (in the browser's own text size, like the styles for it), any number of lines goes beside the editor: above it, the target would push the editor out of sight. */
const LOW_WINDOW = '(max-height: 43.75em)';
/** Under this height the bar under the editor lets go of the bottom of the window (`.dock`). */
const TINY_WINDOW = '(max-height: 30em)';
const fitsBeside = (l: Level, low: boolean): boolean =>
  l.kind === 'edit' && !l.practice && (low || Math.max(l.text.length, l.target.length) >= BESIDE_LINES) && [...l.text, ...l.target].every((line) => line.length <= BESIDE_CHARS);

/** The class of the box around the target and the editor. */
export const workClass = (level: Level, low: boolean): string =>
  // A long file: the target is small and folded, always beside the editor.
  level.kind === 'edit' && level.scroll ? 'work work-beside work-long' : fitsBeside(level, low) ? 'work work-beside' : level.text.length >= TALL_LINES && !level.scroll ? 'work work-tall' : 'work';

export const isLowWindow = () => matchMedia(LOW_WINDOW).matches;
export const isTinyWindow = () => matchMedia(TINY_WINDOW).matches;
