import { describe, expect, it } from 'vitest';
import { screenOf } from './routes';

describe('addresses typed or shared wrong', () => {
  it('a broken % code opens the home screen instead of throwing', () => {
    expect(screenOf('levels/%E0%A4%A', '')).toEqual({ name: 'select' });
    expect(screenOf('levels/50%', '')).toEqual({ name: 'select' });
  });

  it('a daily address needs a real date', () => {
    expect(screenOf('levels/move-hjkl', '?daily=2026-12-07&tier=beginner')).toMatchObject({ mode: { kind: 'daily', date: '2026-12-07' } });
    for (const bad of ['tomorrow', '2026-13-40', '2026-02-31']) {
      expect(screenOf('levels/move-hjkl', `?daily=${bad}&tier=beginner`), bad).toEqual({ name: 'play', levelId: 'move-hjkl', attempt: 0 });
    }
  });
});
