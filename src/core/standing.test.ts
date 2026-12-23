import { describe, expect, it } from 'vitest';
import { SERVER_PROGRESS_SIZE, standing } from './standing';

const board = (done: number[]) => ({ total: 141, me: null, rows: done.map((d, i) => ({ username: `p${i}`, done: d, furthest: null })) });
const line = (r: ReturnType<typeof standing>['short'][number]) => (r === 'gap' ? '…' : `${r.rank ?? '-'}.${r.me ? '*' : r.username}`);

describe('standing', () => {
  it('shows the top and the players around you, and who to catch up with', () => {
    const s = standing(board([90, 80, 70, 60, 50, 40, 30, 20, 10, 5, 4]), 'ada', 12, null);
    expect(s.short.map(line)).toEqual(['1.p0', '2.p1', '3.p2', '…', '7.p6', '8.p7', '9.*', '10.p8', '11.p9', '…']);
    expect(s.next).toEqual({ username: 'p7', levels: 8 });
    expect(s.rows).toHaveLength(12);
  });

  it('gives the same place to the same number of levels', () => {
    expect(standing(board([9, 5, 5, 5, 2]), 'ada', 5, null).rows.map(line)).toEqual(['1.p0', '2.p1', '2.p2', '2.p3', '2.*', '6.p4']);
  });

  it('uses the progress on this device, not an older upload', () => {
    const b = board([9, 5]);
    b.rows.push({ username: 'ada', done: 1, furthest: null });
    expect(standing(b, 'ada', 7, null).rows.map(line)).toEqual(['1.p0', '2.*', '3.p1']);
  });

  it('works without an account, and has no place before the first level', () => {
    expect(standing(board([9, 5]), null, 6, null).rows.map(line)).toEqual(['1.p0', '2.*', '3.p1']);
    const s = standing(board([9, 5]), null, 0, null);
    expect(s.rows.some((r) => r.me)).toBe(false);
    expect(s.next).toBeNull();
  });

  it('claims no place below a full list', () => {
    const full = board(Array.from({ length: SERVER_PROGRESS_SIZE }, (_, i) => 200 - i));
    const s = standing(full, 'ada', 3, null);
    expect(s.rows.at(-1)).toMatchObject({ me: true, rank: null });
    expect(s.next).toEqual({ username: 'p99', levels: 98 });
    expect(standing(full, 'ada', 101, null).rows.at(-1)).toMatchObject({ me: true, rank: 100 });
  });

  it('nobody ahead: nobody to catch up with', () => {
    expect(standing(board([4]), 'ada', 6, null).next).toBeNull();
  });
});
