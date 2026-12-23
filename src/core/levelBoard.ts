import type { LevelBoard } from './cloud';

/** How many rows the server sends at most (server LIMITS.boardSize). */
export const SERVER_BOARD_SIZE = 20;

export interface PlaceRow {
  rank: number;
  username: string;
  keys: number;
  me: boolean;
}

export interface Placed {
  /** The first rows, the player among them when they rank there. */
  top: PlaceRow[];
  /** The player's place; rank is null when it is below the rows the server sent. */
  mine: { rank: number | null; keys: number } | null;
}

/** Places for rows from few keys to many. The same number of keys is the same place: the shortest path is first place for everyone who finds it. */
export function keyRanks(rows: readonly { keys: number }[]): number[] {
  return rows.map((r) => rows.filter((o) => o.keys < r.keys).length + 1);
}

/**
 * One level's fewest-keys table with the player's own best merged in. Plays
 * reach the server on the next sync, so right after a finish the server does
 * not have it yet: the local best counts already. A new best goes after the
 * equal ones, which were there first.
 */
export function placeOnBoard(board: LevelBoard, me: string | null, localKeys: number | null, size = 5): Placed {
  const serverMine = me !== null ? (board.rows.find((r) => r.username === me)?.keys ?? board.me?.keys ?? null) : null;
  const myKeys = me !== null ? minOf(serverMine, localKeys) : null;
  const others = board.rows.filter((r) => r.username !== me).map((r) => ({ username: r.username, keys: r.keys }));

  if (me === null || myKeys === null) {
    const ranks = keyRanks(others);
    return { top: others.slice(0, size).map((r, i) => ({ rank: ranks[i]!, ...r, me: false })), mine: null };
  }

  // Unchanged from the server: keep its order.
  const unchanged = serverMine !== null && serverMine === myKeys;
  const serverIndex = board.rows.findIndex((r) => r.username === me);
  let at: number;
  if (unchanged && serverIndex >= 0) at = board.rows.slice(0, serverIndex).filter((r) => r.username !== me).length;
  else at = others.filter((r) => r.keys <= myKeys).length;

  // Below a full list only the server knows the place, except when the last rows have as many keys.
  const listed = at < others.length || board.rows.length < SERVER_BOARD_SIZE || others[at - 1]?.keys === myKeys;
  const rank = listed ? others.filter((r) => r.keys < myKeys).length + 1 : unchanged && board.me ? board.me.rank : null;

  const all = [...others];
  if (listed) all.splice(at, 0, { username: me, keys: myKeys });
  const ranks = keyRanks(all);
  const top = all.slice(0, size).map((r, i) => ({ rank: ranks[i]!, ...r, me: r.username === me }));
  return { top, mine: { rank, keys: myKeys } };
}

function minOf(a: number | null, b: number | null): number | null {
  if (a === null) return b;
  if (b === null) return a;
  return Math.min(a, b);
}
