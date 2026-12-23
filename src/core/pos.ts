import type { Pos } from './types';

/** On its own, so that the home screen does not load every motion for it. */
export function samePos(a: Pos, b: Pos): boolean {
  return a.line === b.line && a.ch === b.ch;
}
