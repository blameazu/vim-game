/** Character range in `target` that differs from `current` (common prefix/suffix trimmed). */
export function lineDiff(current: string | undefined, target: string): { from: number; to: number } | null {
  if (current === target) return null;
  const cur = current ?? '';
  let from = 0;
  while (from < cur.length && from < target.length && cur[from] === target[from]) from++;
  let a = cur.length;
  let b = target.length;
  while (a > from && b > from && cur[a - 1] === target[b - 1]) {
    a--;
    b--;
  }
  return { from, to: Math.max(b, from) };
}
