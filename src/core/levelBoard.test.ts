import { describe, expect, it } from 'vitest';
import type { LevelBoard } from './cloud';
import { placeOnBoard, SERVER_BOARD_SIZE } from './levelBoard';

const board = (rows: [string, number][], me: LevelBoard['me'] = null): LevelBoard => ({
  level: 'x',
  version: 1,
  rows: rows.map(([username, keys], i) => ({ username, keys, verified: true, at: i })),
  me,
});
const names = (p: ReturnType<typeof placeOnBoard>) => p.top.map((r) => `${r.rank}.${r.username}:${r.keys}${r.me ? '*' : ''}`);

describe('placeOnBoard', () => {
  it('lists the top rows without a player', () => {
    const p = placeOnBoard(board([['zoe', 5], ['bob', 7]]), null, 3);
    expect(names(p)).toEqual(['1.zoe:5', '2.bob:7']);
    expect(p.mine).toBeNull();
  });

  it('puts a local best the server does not have yet in its place, after equal ones', () => {
    const p = placeOnBoard(board([['zoe', 5], ['bob', 7], ['amy', 9]]), 'ada', 7);
    expect(names(p)).toEqual(['1.zoe:5', '2.bob:7', '2.ada:7*', '4.amy:9']);
    expect(p.mine).toEqual({ rank: 2, keys: 7 });
  });

  it('uses the better of the server and local scores', () => {
    const p = placeOnBoard(board([['zoe', 5], ['ada', 9]], { keys: 9, verified: true, rank: 2 }), 'ada', 4);
    expect(names(p)).toEqual(['1.ada:4*', '2.zoe:5']);
    const q = placeOnBoard(board([['ada', 3], ['zoe', 5]], { keys: 3, verified: true, rank: 1 }), 'ada', 6);
    expect(names(q)).toEqual(['1.ada:3*', '2.zoe:5']);
  });

  it('keeps the server order when the score did not change', () => {
    const p = placeOnBoard(board([['ada', 5], ['zoe', 5]], { keys: 5, verified: true, rank: 1 }), 'ada', 5);
    expect(names(p)).toEqual(['1.ada:5*', '1.zoe:5']);
  });

  it('shows only five rows, with the player’s rank below them', () => {
    const p = placeOnBoard(board([['a', 1], ['b', 2], ['c', 3], ['d', 4], ['e', 5], ['f', 6]]), 'ada', 8);
    expect(p.top).toHaveLength(5);
    expect(p.mine).toEqual({ rank: 7, keys: 8 });
  });

  it('has no rank for a score below a full board, unless the server knows it', () => {
    const full = Array.from({ length: SERVER_BOARD_SIZE }, (_, i) => [`p${i}`, i + 1] as [string, number]);
    expect(placeOnBoard(board(full), 'ada', 99).mine).toEqual({ rank: null, keys: 99 });
    expect(placeOnBoard(board(full, { keys: 99, verified: false, rank: 41 }), 'ada', 99).mine).toEqual({ rank: 41, keys: 99 });
  });

  it('is first place for everyone who finds the shortest path, however late', () => {
    const full = Array.from({ length: SERVER_BOARD_SIZE }, (_, i) => [`p${i}`, 3] as [string, number]);
    const p = placeOnBoard(board(full), 'ada', 3);
    expect(names(p)).toEqual(['1.p0:3', '1.p1:3', '1.p2:3', '1.p3:3', '1.p4:3']);
    expect(p.mine).toEqual({ rank: 1, keys: 3 });
  });

  it('shows nothing of the player who has not finished the level', () => {
    expect(placeOnBoard(board([['zoe', 5]]), 'ada', null).mine).toBeNull();
  });
});
