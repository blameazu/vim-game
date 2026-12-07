import { describe, expect, it } from 'vitest';
import { untilNextDay } from './Home';

describe('daily countdown', () => {
  it('counts down to the next UTC midnight, rounding up to whole minutes', () => {
    expect(untilNextDay(Date.parse('2026-12-07T18:47:30Z'))).toEqual({ h: 5, m: 13 });
    expect(untilNextDay(Date.parse('2026-12-07T23:59:59Z'))).toEqual({ h: 0, m: 1 });
    expect(untilNextDay(Date.parse('2026-12-08T00:00:00Z'))).toEqual({ h: 24, m: 0 });
  });
});
