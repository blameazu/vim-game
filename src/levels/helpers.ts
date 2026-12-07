import type { CommandIntro, Key, KnownSolution, Localized, Pos } from '../core/types';
import { parseKeys } from '../core/keys';

export const L = (en: string): Localized => ({ en });
export const cmd = (keys: string, description: string): CommandIntro => ({ keys, description: L(description) });
export const keys = (s: string): Key[] => parseKeys(s);

/** A best-known solution that no solver has checked. */
export const known = (s: string): KnownSolution => ({ keys: parseKeys(s), proven: false });
/** A solution the solver proved shortest (checked by tests). */
export const proven = (s: string): KnownSolution => ({ keys: parseKeys(s), proven: true });

/**
 * Position of the n-th occurrence of `needle` on a line, plus an offset.
 * Keeps level data readable and avoids counting columns by hand.
 */
export function at(lines: readonly string[], line: number, needle: string, n = 0, offset = 0): Pos {
  const text = lines[line];
  if (text === undefined) throw new Error(`no line ${line}`);
  let ch = -1;
  for (let i = 0; i <= n; i++) {
    ch = text.indexOf(needle, ch + 1);
    if (ch < 0) throw new Error(`"${needle}" #${n} not found on line ${line}: ${text}`);
  }
  return { line, ch: ch + offset };
}

/** Last character of a line. */
export const end = (lines: readonly string[], line: number): Pos => ({ line, ch: Math.max(0, lines[line]!.length - 1) });

// Command sets, growing chapter by chapter.
export const HJKL = ['h', 'j', 'k', 'l'];
export const LINE = [...HJKL, 'w', 'b', 'e', '0', '^', '$'];
export const FIND = [...LINE, 'f', 'F', 't', 'T', ';', ','];
export const JUMP = [...FIND, 'count', 'gg', 'G', '{', '}', '%', '/', 'n'];
export const BASIC_EDIT = ['i', 'x', 'u'];
export const EDIT = [...JUMP, ...BASIC_EDIT, 'a', 'A', 'o', 'O', 'r', 'dd'];
export const OPS = [...EDIT, 'd', 'c', 'y', 'yy', 'p', 'P'];
export const OBJECTS = [...OPS, 'iw', 'aw', 'i"', 'i(', 'ip'];
export const ALL = [...OBJECTS, '.'];
