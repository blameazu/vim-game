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

/**
 * One level's fewest-keys table with the player's own best merged in. Plays
 * reach the server on the next sync, so right after a finish the server does
 * not have it yet: the local best counts already. A new best goes after the
 * equal ones, which were there first.
 */
export function placeOnBoard(board: LevelBoard, me: string | null, localKeys: number | null, size = 5): Placed {
  const serverMine = me ? (board.rows.find((r) => r.username === me)?.keys ?? board.me?.keys ?? null) : null;
  const myKeys = me ? minOf(serverMine, localKeys) : null;
  const others = board.rows.filter((r) => r.username !== me).map((r) => ({ username: r.username, keys: r.keys }));

  if (!me || myKeys === null) {
    return { top: others.slice(0, size).map((r, i) => ({ rank: i + 1, ...r, me: false })), mine: null };
  }

  // Unchanged from the server: keep its order and rank.
  const unchanged = serverMine !== null && serverMine === myKeys;
  const serverIndex = board.rows.findIndex((r) => r.username === me);
  let at: number;
  if (unchanged && serverIndex >= 0) at = board.rows.slice(0, serverIndex).filter((r) => r.username !== me).length;
  else at = others.filter((r) => r.keys <= myKeys).length;

  const listed = at < others.length || board.rows.length < SERVER_BOARD_SIZE;
  let rank: number | null = listed ? at + 1 : null;
  if (unchanged && serverIndex < 0 && board.me) rank = board.me.rank;

  const all = [...others];
  if (rank !== null && rank === at + 1) all.splice(at, 0, { username: me, keys: myKeys });
  const top = all.slice(0, size).map((r, i) => ({ rank: i + 1, ...r, me: r.username === me }));
  return { top, mine: { rank, keys: myKeys } };
}

function minOf(a: number | null, b: number | null): number | null {
  if (a === null) return b;
  if (b === null) return a;
  return Math.min(a, b);
}
