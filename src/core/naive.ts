import type { EditLevel, Key } from './types';

/**
 * The keys a beginner who knows only h j k l, x and i (plus A at a line end)
 * would press to edit the text into the target, line by line. Used to test
 * the coach. Returns null when the edit needs more than that (lines added or
 * removed, or appending without A).
 */
export function naiveEditPath(level: EditLevel): Key[] | null {
  const lines = [...level.text];
  const target = level.target;
  if (lines.length !== target.length) return null;
  const keys: Key[] = [];
  let line = level.start.line;
  let col = level.start.ch;
  const clamp = (l: number, c: number) => Math.max(0, Math.min(c, lines[l]!.length - 1));
  for (let i = 0; i < lines.length; i++) {
    const from = lines[i]!;
    const to = target[i]!;
    if (from === to) continue;
    let p = 0;
    while (p < from.length && p < to.length && from[p] === to[p]) p++;
    let s = 0;
    while (s < from.length - p && s < to.length - p && from[from.length - 1 - s] === to[to.length - 1 - s]) s++;
    const del = from.length - p - s;
    const ins = to.slice(p, to.length - s);
    // Go to line i, then to column p (or the last column, to append).
    while (line < i) { keys.push('j'); line++; }
    while (line > i) { keys.push('k'); line--; }
    col = clamp(line, col);
    const goal = Math.min(p, Math.max(0, from.length - 1));
    while (col < goal) { keys.push('l'); col++; }
    while (col > goal) { keys.push('h'); col--; }
    for (let k = 0; k < del; k++) keys.push('x');
    let now = from.slice(0, p) + from.slice(p + del);
    // x at the line end leaves the cursor on the new last letter: typing then means appending.
    col = Math.min(col, Math.max(0, now.length - 1));
    const append = p >= now.length && now.length > 0;
    if (ins) {
      if (append) {
        if (!level.allowed.includes('A')) return null;
        keys.push('A');
      } else keys.push('i');
      for (const c of ins) keys.push(c === ' ' ? '<Space>' : c);
      keys.push('<Esc>');
      now = now.slice(0, p) + ins + now.slice(p);
      col = Math.max(0, p + ins.length - 1);
    } else col = Math.min(col, Math.max(0, now.length - 1));
    lines[i] = now;
  }
  if (level.requireWq) keys.push(':', 'w', 'q', '<CR>');
  return keys;
}
