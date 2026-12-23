import type { ProgressBoard } from './cloud';

/** How many players the server lists at most (server LIMITS.progressSize). */
export const SERVER_PROGRESS_SIZE = 100;
const TOP = 3;
const AROUND = 2;

export interface StandRow {
  /** Players with the same number of levels share a place. Null: below everyone the server lists. */
  rank: number | null;
  username: string;
  done: number;
  furthest: string | null;
  me: boolean;
}

export interface Standing {
  rows: StandRow[];
  /** The rows worth reading first, 'gap' where some are left out: the top, and the players around you. */
  short: (StandRow | 'gap')[];
  /** The player just ahead, and how many more levels it takes to be level with them. */
  next: { username: string; levels: number } | null;
}

/**
 * The progress board with the player in it, from the progress on this device: it also works before the
 * next upload, and without an account (`me` null) to show where they would be.
 */
export function standing(board: ProgressBoard, me: string | null, done: number, furthest: string | null): Standing {
  const others = board.rows.filter((r) => me === null || r.username !== me);
  const rankOf = (n: number) => others.filter((r) => r.done > n).length + (done > n ? 1 : 0) + 1;
  const rows: StandRow[] = others.map((r) => ({ ...r, rank: rankOf(r.done), me: false }));
  if (done > 0) {
    const at = others.filter((r) => r.done >= done).length;
    const listed = at < others.length || board.rows.length < SERVER_PROGRESS_SIZE || others[at - 1]?.done === done;
    rows.splice(at, 0, { rank: listed ? rankOf(done) : null, username: me ?? '', done, furthest, me: true });
  }
  const mine = rows.findIndex((r) => r.me);
  const shown = rows.map((_, i) => i < (mine < 0 ? TOP + 2 * AROUND : TOP) || (mine >= 0 && Math.abs(i - mine) <= AROUND));
  // A gap of one row takes as much room as the row.
  rows.forEach((_, i) => {
    if (!shown[i] && shown[i - 1] && shown[i + 1]) shown[i] = true;
  });
  const short = rows.flatMap((r, i): (StandRow | 'gap')[] => (shown[i] ? [r] : shown[i - 1] ? ['gap'] : []));
  const ahead = done > 0 ? others.filter((r) => r.done > done).at(-1) : undefined;
  return { rows, short, next: ahead ? { username: ahead.username, levels: ahead.done - done } : null };
}
