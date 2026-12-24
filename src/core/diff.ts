export interface Range {
  from: number;
  to: number;
}

/** The longest common subsequence of two lists, as index pairs in order. */
function common(a: readonly string[], b: readonly string[]): [number, number][] {
  const n = a.length;
  const m = b.length;
  // same[i][j]: how many entries a from i on and b from j on can share, in order.
  const same = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--) same[i]![j] = a[i] === b[j] ? same[i + 1]![j + 1]! + 1 : Math.max(same[i + 1]![j]!, same[i]![j + 1]!);
  const out: [number, number][] = [];
  for (let i = 0, j = 0; i < n && j < m; ) {
    if (a[i] === b[j]) out.push([i++, j++]);
    else if (same[i + 1]![j]! >= same[i]![j + 1]!) i++;
    else j++;
  }
  return out;
}

const pieces = (line: string): string[] => line.match(/\w+|\s|[^\w\s]/g) ?? [];

/** What two lines of text do not share, as places in each. */
export interface Changes {
  current: Range[];
  target: Range[];
}

/**
 * The parts that differ, word by word; none when the lines are the same. Where a word only has other letters in it,
 * only those count. Each part of one line belongs to the part of the other with the same index; an empty one is a
 * place where the other line has something more.
 */
export function lineChanges(current: string, target: string): Changes {
  const out: Changes = { current: [], target: [] };
  if (current === target) return out;
  const a = pieces(current);
  const b = pieces(target);
  let [ai, bi, aAt, bAt] = [0, 0, 0, 0];
  for (const [i, j] of [...common(a, b), [a.length, b.length] as const]) {
    const old = a.slice(ai, i).join('');
    const now = b.slice(bi, j).join('');
    if (old !== now) {
      const [start, end] = i - ai === 1 && j - bi === 1 ? sharedEnds(old, now) : [0, 0];
      out.current.push({ from: aAt + start, to: aAt + old.length - end });
      out.target.push({ from: bAt + start, to: bAt + now.length - end });
    }
    aAt += old.length + (a[i]?.length ?? 0);
    bAt += now.length + (b[j]?.length ?? 0);
    ai = i + 1;
    bi = j + 1;
  }
  return out;
}

/** How many letters two words share at the start, and then at the end. */
function sharedEnds(old: string, now: string): [number, number] {
  const short = Math.min(old.length, now.length);
  let start = 0;
  while (start < short && old[start] === now[start]) start++;
  let end = 0;
  while (end < short - start && old[old.length - 1 - end] === now[now.length - 1 - end]) end++;
  return [start, end];
}

/** Pairs every line of the shorter list with one of the longer, in order, so that the pairs share the most letters. */
function alikeLines(a: readonly string[], b: readonly string[]): [number, number][] {
  const words = [a.map(pieces), b.map(pieces)] as const;
  const shared = a.map((_, i) => b.map((_, j) => common(words[0][i]!, words[1][j]!).reduce((n, [at]) => n + words[0][i]![at]!.trim().length, 0)));
  const short = Math.min(a.length, b.length);
  // best[i][j]: the most letters shared by lines from i and j on, when none of the shorter list is left out.
  const best = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(-Infinity));
  for (let i = a.length; i >= 0; i--)
    for (let j = b.length; j >= 0; j--) {
      if (a.length === short ? i === a.length : j === b.length) best[i]![j] = 0;
      else if (i < a.length && j < b.length) best[i]![j] = Math.max(shared[i]![j]! + best[i + 1]![j + 1]!, a.length === short ? best[i]![j + 1]! : best[i + 1]![j]!);
    }
  const out: [number, number][] = [];
  for (let i = 0, j = 0; i < a.length && j < b.length; ) {
    if (best[i]![j] === shared[i]![j]! + best[i + 1]![j + 1]!) out.push([i++, j++]);
    else if (a.length === short) j++;
    else i++;
  }
  return out;
}

/**
 * Which line of `current` each line of `target` belongs to, or null for a line that is still missing.
 * Lines that are the same find each other even when one above them has to go, so a single extra line
 * does not make every line under it look wrong. The rest pair up in order: one by one where there are as many
 * of both, else each with the line it is most like.
 */
export function pairLines(current: readonly string[], target: readonly string[]): (number | null)[] {
  const pairs: (number | null)[] = target.map(() => null);
  let i = 0;
  let j = 0;
  for (const [ci, tj] of [...common(current, target), [current.length, target.length] as const]) {
    if (ci - i === tj - j || ci === i || tj === j) for (; i < ci && j < tj; i++, j++) pairs[j] = i;
    else for (const [a, b] of alikeLines(current.slice(i, ci), target.slice(j, tj))) pairs[j + b] = i + a;
    if (tj < target.length) pairs[tj] = ci;
    i = ci + 1;
    j = tj + 1;
  }
  return pairs;
}

/** What the player is shown of a long target: its lines, and in their place what stays the same or goes away. */
export type TargetRow = { kind: 'line'; index: number } | { kind: 'same'; count: number } | { kind: 'gone'; count: number };

/** Lines around a change that are shown too, to find the place. */
const AROUND = 1;

/** A long target without the parts that `from`, the text at the start, already has right. */
export function foldTarget(from: readonly string[], target: readonly string[]): TargetRow[] {
  const pairs = pairLines(from, target);
  const kept = new Set(pairs);
  /** Lines of `from` that go away just before each line of the target (and after its last one). */
  const gone = target.concat('').map(() => 0);
  for (let i = 0, j = 0; i < from.length; i++) {
    while (j < target.length && (pairs[j] === null || pairs[j]! < i)) j++;
    if (!kept.has(i)) gone[j]!++;
  }
  const changed = target.map((line, j) => pairs[j] === null || from[pairs[j]!] !== line);
  const shown = target.map((_, j) => {
    for (let n = j - AROUND; n <= j + AROUND; n++) if (changed[n]) return true;
    return gone[j]! > 0 || gone[j + 1]! > 0;
  });
  const rows: TargetRow[] = [];
  let hidden = 0;
  const flush = () => {
    if (hidden > 0) rows.push({ kind: 'same', count: hidden });
    hidden = 0;
  };
  for (let j = 0; j <= target.length; j++) {
    if (gone[j]! > 0) {
      flush();
      rows.push({ kind: 'gone', count: gone[j]! });
    }
    if (j === target.length) break;
    // One line takes no more room than the note that it is left out.
    if (shown[j] || (hidden === 0 && (j === target.length - 1 || shown[j + 1]))) {
      flush();
      rows.push({ kind: 'line', index: j });
    } else hidden++;
  }
  flush();
  return rows;
}

/** What has to change in each line of `current`: [] for a line that is right, the whole line for one that has to go. */
export function toChange(current: readonly string[], target: readonly string[]): Range[][] {
  const out = current.map((line) => [{ from: 0, to: line.length }]);
  pairLines(current, target).forEach((i, j) => {
    if (i !== null) out[i] = lineChanges(current[i]!, target[j]!).current;
  });
  return out;
}
