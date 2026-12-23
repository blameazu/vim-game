/**
 * What `=` does: give a line the indent its place in the code asks for. Real Vim asks the file type
 * for the rule; this one follows Vim's 'cindent' for code in braces with one statement per line,
 * which is all that levels with `=` use (compared with Vim by scripts/compare-vim.ts).
 */

/** Spaces of one indent step. */
export const SHIFT_WIDTH = 2;

const indentOf = (line: string): number => line.search(/\S|$/);

/**
 * The line where the brace that is still open before `line` was opened, or -1. A } in the first column
 * ends a function, so Vim looks no further back.
 */
function openerOf(lines: readonly string[], line: number): number {
  let closed = 0;
  for (let i = line - 1; i >= 0; i--) {
    const text = lines[i]!;
    for (let c = text.length - 1; c >= 0; c--) {
      if (text[c] === '}') {
        if (c === 0) return -1;
        closed++;
      } else if (text[c] === '{' && closed-- === 0) return i;
    }
  }
  return -1;
}

/** The indent `line` should have, going by the lines above it as they are now. */
export function indentFor(lines: readonly string[], line: number): number {
  const opener = openerOf(lines, line);
  if (opener >= 0 && /^\s*}/.test(lines[line]!)) return indentOf(lines[opener]!);
  let above = line - 1;
  while (above >= 0 && !lines[above]!.trim()) above--;
  if (above === opener) return opener < 0 ? 0 : indentOf(lines[opener]!) + SHIFT_WIDTH;
  // The statement above sets the example: for a block, the line it began on (the `if` of an `else`).
  const block = /^\s*}/.test(lines[above]!);
  if (block && opener < 0) return 0;
  let start = above;
  while (start >= 0 && /^\s*}/.test(lines[start]!)) start = openerOf(lines, start);
  return start < 0 ? 0 : indentOf(lines[start]!);
}

/** The lines from `first` to `last` with the indent they should have, from the top down. */
export function straighten(lines: readonly string[], first: number, last: number): string[] {
  const out = [...lines];
  for (let i = first; i <= last; i++) {
    const text = out[i]!.trimStart();
    out[i] = text && ' '.repeat(indentFor(out, i)) + text;
  }
  return out.slice(first, last + 1);
}
