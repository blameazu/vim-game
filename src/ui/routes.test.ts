import { describe, expect, it } from 'vitest';
import { pathOf, screenOf } from './routes';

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

describe('daily set address (stage 54)', () => {
  it('has an address that opens it again', () => {
    expect(screenOf('endless/daily', '?date=2026-12-23&vs=312&s=2')).toEqual({ name: 'endless', daily: { date: '2026-12-23', vs: 312 } });
    // A link from before the rounds changed (stage 101): the set opens, the friend's speed is not compared.
    expect(screenOf('endless/daily', '?date=2026-12-23&vs=312')).toEqual({ name: 'endless', daily: { date: '2026-12-23' } });
    expect(screenOf('endless/daily', '?date=2026-12-23&vs=312&s=1')).toEqual({ name: 'endless', daily: { date: '2026-12-23' } });
    expect(screenOf('endless/daily', '?date=2026-12-23&vs=abc')).toEqual({ name: 'endless', daily: { date: '2026-12-23' } });
    // Without a date (from a search engine or the installed app's menu): today's set.
    expect(screenOf('endless/daily', '')).toEqual({ name: 'endless', daily: { date: new Date().toISOString().slice(0, 10) } });
    expect(screenOf('endless/daily', '?date=2026-02-31')).toEqual({ name: 'select' });
    expect(screenOf('endless/daily/2026-12-23', '?vs=312&s=2')).toEqual({ name: 'endless', daily: { date: '2026-12-23', vs: 312 } });
    expect(screenOf('endless/daily/nonsense', '')).toEqual({ name: 'select' });
    expect(pathOf({ name: 'endless', daily: { date: '2026-12-23', vs: 5 } })).toBe('endless/daily?date=2026-12-23&vs=5&s=2');
    expect(pathOf({ name: 'endless', daily: { date: '2026-12-23' } })).toBe('endless/daily?date=2026-12-23');
  });
});

describe('chapter drill address (stage 65)', () => {
  it('opens a chapter drill', () => {
    expect(screenOf('endless/chapter/21', '')).toEqual({ name: 'endless', chapter: 21 });
    expect(pathOf({ name: 'endless', chapter: 7 })).toBe('endless/chapter/7');
    expect(screenOf('endless/chapter/x', '')).toEqual({ name: 'select' });
  });
});

describe("own text address (stage 104)", () => {
  it('opens the paste box, and never carries the text', () => {
    expect(screenOf('endless/own', '')).toEqual({ name: 'endless', own: true });
    expect(screenOf('endless/own', '?text=hello')).toEqual({ name: 'endless', own: true });
    expect(pathOf({ name: 'endless', own: true })).toBe('endless/own');
    expect(screenOf('endless/own/x', '')).toEqual({ name: 'select' });
  });
});
