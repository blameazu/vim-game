/**
 * `:` commands on lines by their numbers (stage 108): `:12`, `:2,5d`, `:7m3`, `:2,5t.`, `:.,+3s/a/b/`. The game has
 * no level for them. The long tasks take them, because whoever knows them from Vim will use them there.
 */
export interface LineCommand {
  /** The lines as they were typed, empty for the line of the cursor. */
  range: string;
  /** "" goes to the line. `rest` is what follows the name; for `s`, `g` and `v` with its first slash. */
  verb: '' | 'd' | 't' | 'm' | 's' | 'g' | 'g!' | 'v' | 'norm' | 'sort';
  rest: string;
}

/** A number, `.`, `$` or an end of the selection, and steps from there: `5`, `.+2`, `$-1`, `+3`. */
const ADDRESS = "(?:(?:\\d+|\\.|\\$|'<|'>)(?:[+-]\\d*)*|(?:[+-]\\d*)+)";
const COMMAND = new RegExp(`^(%|(?:${ADDRESS}(?:,${ADDRESS})?)?)\\s*(.*)$`);
const VERBS: readonly [RegExp, LineCommand['verb']][] = [
  [/^()$/, ''],
  [/^d(?:elete)?()$/, 'd'],
  [new RegExp(`^(?:t|co|copy)\\s*(${ADDRESS})$`), 't'],
  [new RegExp(`^m(?:ove)?\\s*(${ADDRESS})$`), 'm'],
  [/^s(?:ubstitute)?(\/.*)$/, 's'],
  [/^g(?:lobal)?(\/.*)$/, 'g'],
  [/^g(?:lobal)?!(\/.*)$/, 'g!'],
  [/^v(?:global)?(\/.*)$/, 'v'],
  [/^norm(?:al)?(!?\s.*)$/, 'norm'],
  [/^sort()$/, 'sort'],
];

/** Null for anything else. `:d`, `:t` and `:m` count without lines too: they then work on the line of the cursor. */
export function lineCommand(text: string): LineCommand | null {
  const [, range, command] = COMMAND.exec(text.trim())!;
  for (const [form, verb] of VERBS) {
    const m = form.exec(command!);
    if (m) return range || ['d', 't', 'm'].includes(verb) ? { range: range!, verb, rest: m[1]! } : null;
  }
  return null;
}

export interface Lines {
  /** Counted from 0, the last one included. */
  from: number;
  to: number;
}

/** `:s`, `:g` and `:d` are jumps in Vim when they do something, so Ctrl-o goes back from them. `:12`, `:t` and `:m` are not. */
export const isJump = (verb: LineCommand['verb']): boolean => ['s', 'g', 'g!', 'v', 'd'].includes(verb);

/** The line that an address means, counted from 1. Vim allows 0 in front of the first line for `t` and `m`. */
export function lineOf(address: string, cursor: number, count: number, selected: Lines): number {
  const [, base, steps] = /^(\d+|\.|\$|'<|'>)?(.*)$/.exec(address)!;
  const start = base === undefined || base === '.' ? cursor + 1 : base === '$' ? count : base === "'<" ? selected.from + 1 : base === "'>" ? selected.to + 1 : Number(base);
  return [...steps!.matchAll(/([+-])(\d*)/g)].reduce((n, [, sign, by]) => n + (sign === '-' ? -1 : 1) * Number(by || 1), start);
}

/** The lines of a command, or null when they are not in the text or in the wrong order (Vim then does nothing). */
export function linesOf(range: string, cursor: number, count: number, selected: Lines): Lines | null {
  if (range === '%') return { from: 0, to: count - 1 };
  const ends = range === '' ? ['.'] : range.split(',');
  const [first, last = first] = ends.map((a) => lineOf(a, cursor, count, selected)) as [number, number?];
  // Line 0 means the first line, as in Vim.
  return first < 0 || last < first || last > count ? null : { from: Math.max(0, first - 1), to: Math.max(0, last - 1) };
}

export interface Placed {
  text: string[];
  /** The line the cursor ends on: the last one that was copied or moved. */
  cursor: number;
}

/** `:t` and `:m`: the lines `from` to `to` again, or instead, below line `below` (counted from 1, 0 is the top). */
export function placeLines(text: readonly string[], verb: 't' | 'm', { from, to }: Lines, below: number): Placed | null {
  if (below < 0 || below > text.length) return null;
  const block = text.slice(from, to + 1);
  if (verb === 't') return { text: [...text.slice(0, below), ...block, ...text.slice(below)], cursor: below + block.length - 1 };
  // Lines cannot move into themselves. Right above or below themselves they stay where they are.
  if (below > from && below <= to) return null;
  if (below === from || below === to + 1) return { text: [...text], cursor: to };
  const rest = [...text.slice(0, from), ...text.slice(to + 1)];
  const at = below > to ? below - block.length : below;
  return { text: [...rest.slice(0, at), ...block, ...rest.slice(at)], cursor: at + block.length - 1 };
}
