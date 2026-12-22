import { describe, expect, it } from 'vitest';
import { reviewQueue } from './review';
import { emptySave, setReviewCard } from './storage';
import { LEVELS, levelById } from '../levels';

describe('review queue', () => {
  it('counts calendar days (UTC) since the last practice, whatever the hour', () => {
    const daysSince = (last: string) => {
      const save = setReviewCard(emptySave(), 'w', { box: 0, due: '2026-12-21', last });
      const reason = reviewQueue(save, LEVELS, levelById, '2026-12-22')[0]!.reason;
      return reason.kind === 'due' ? reason.daysSince : null;
    };
    expect(daysSince('2026-12-21T01:00:00.000Z')).toBe(1);
    expect(daysSince('2026-12-21T18:00:00.000Z')).toBe(1);
    expect(daysSince('2026-12-19T18:00:00.000Z')).toBe(3);
  });
});
