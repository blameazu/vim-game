import type { Key, Level, Pos } from './types';
import type { SaveData } from './storage';
import { simulate } from './motions';

/**
 * The ghost (stage 5): when replaying a finished movement level, the cursor of
 * the player's own best finish is shown at the same key count.
 */
export interface Ghost {
  keys: readonly Key[];
  /** Cursor after each key; positions[0] is the start. */
  positions: readonly Pos[];
}

/**
 * The best finished play of this level version that is still in the records:
 * fewest keys, the earliest one on a tie. Movement levels only.
 */
export function ghostFor(save: SaveData, level: Level): Ghost | null {
  if (level.kind !== 'move') return null;
  let best: { keys: Key[]; total: number } | null = null;
  for (const r of save.records) {
    if (r.levelId !== level.id || r.levelVersion !== level.version || !r.completed) continue;
    if (!best || r.totalKeys < best.total) best = { keys: r.keys.map((k) => k.key), total: r.totalKeys };
  }
  if (!best) return null;
  const positions = simulate(level.text, level.start, best.keys).map((f) => f.cursor);
  return { keys: best.keys, positions };
}

/** Where the ghost is after `step` keys; it stays on its last spot once its path ends. */
export function ghostAt(ghost: Ghost, step: number): Pos {
  return ghost.positions[Math.min(Math.max(step, 0), ghost.positions.length - 1)]!;
}
