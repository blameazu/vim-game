import { describe, expect, it } from 'vitest';
import { PROFILES, simulate } from './endlessSim';
import { MAX_ASKED, emptyEndless, parseEndless, pickFocus, retryFocus, settled, skillView, addRound, type Round } from './endless';
import { rng } from '../levels/kata';

const profile = (part: string) => PROFILES.find((p) => p.name.includes(part))!;

/**
 * Simulated players over weeks (stage 58): checks that endless practice teaches.
 * The full report: npx vite-node scripts/endless-sim.ts
 */
describe('endless practice with simulated players', () => {
  it('a slow beginner opens new moves at a steady pace, beats the goal about half the days, and round length settles', () => {
    const r = simulate(profile('slow beginner'), 28, 7);
    expect(r.data.open).toBeGreaterThanOrEqual(12);
    const withGoal = r.days.filter((d) => d.goal !== null);
    expect(withGoal.filter((d) => d.beaten).length / withGoal.length).toBeGreaterThan(0.35);
    const rounds = r.days.reduce((a, d) => a + d.rounds, 0);
    // Length changes at most about once in eight rounds.
    expect(r.days.reduce((a, d) => a + d.swings, 0) / rounds).toBeLessThan(0.125);
  }, 120_000);

  it('a move the player never uses is asked often, but not every round, and does not stop new moves for ever', () => {
    const r = simulate(profile('never uses e'), 28, 7);
    const rounds = r.days.reduce((a, d) => a + d.rounds, 0);
    const share = (r.asked['e'] ?? 0) / rounds;
    expect(share).toBeGreaterThan(0.3);
    expect(share).toBeLessThan(0.6);
    expect(r.data.open).toBeGreaterThan(7);
    expect(skillView(r.data, 'e').mastery).toBeLessThan(0.9);
  }, 120_000);

  it('edit rounds: a slow beginner opens edits at a steady pace and beats the goal on most days (stage 65)', () => {
    const r = simulate(profile('slow beginner'), 14, 7, '2026-12-01', 'edit');
    expect(r.data.editOpen).toBeGreaterThanOrEqual(10);
    const withGoal = r.days.filter((d) => d.goal !== null);
    expect(withGoal.filter((d) => d.beaten).length / withGoal.length).toBeGreaterThan(0.4);
    // No edit takes more than about half the rounds.
    const rounds = r.days.reduce((a, d) => a + d.rounds, 0);
    expect(Math.max(...Object.values(r.asked)) / rounds).toBeLessThan(0.5);
  }, 120_000);
});

describe('focus rules (stage 58)', () => {
  const round = (uses: string[], focus = uses[0]!): Round => ({ text: ['a b'], start: { line: 0, ch: 0 }, goal: { line: 0, ch: 2 }, best: uses, uses, focus });

  it('no move is more than about half the rounds', () => {
    let d = { ...emptyEndless() };
    for (let i = 0; i < 12; i++) for (const c of ['h', 'j', 'k', 'l', 'w']) d = addRound(d, round([c]), { used: 1, ms: 300 }, '2026-12-20').data;
    for (let i = 0; i < 12; i++) d = addRound(d, round(['b']), { used: 4, ms: 3000 }, '2026-12-20').data;
    const r = rng(5);
    let b = 0;
    for (let i = 0; i < 4000; i++) if (pickFocus(d, r) === 'b') b++;
    expect(b / 4000).toBeGreaterThan(0.4);
    expect(b / 4000).toBeLessThan(0.55);
  });

  it('a missed move is asked again once, not a third time in a row', () => {
    const rd = round(['w'], 'w');
    expect(retryFocus(rd, ['l', 'l', 'l'], ['l', 'w'])).toBe('w');
    expect(retryFocus(rd, ['l', 'l', 'l'], ['l', 'w'], 'w')).toBeNull();
  });

  it('a move asked for many times stops holding back the next one; old saves read', () => {
    let d = emptyEndless();
    for (let i = 0; i < MAX_ASKED - 1; i++) d = addRound(d, round(['w']), { used: 9, ms: 9000 }, '2026-12-20').data;
    expect(settled(d, 'w')).toBe(false);
    d = addRound(d, round(['w']), { used: 9, ms: 9000 }, '2026-12-20').data;
    expect(settled(d, 'w')).toBe(true);
    expect(parseEndless(JSON.stringify(d)).asked['w']).toBe(MAX_ASKED);
    expect(parseEndless(JSON.stringify({ ...d, asked: undefined })).asked).toEqual({});
  });

  it('mastery measures speed against the player\'s own usual speed when slower than the target', () => {
    let d = emptyEndless();
    // Every move at 1.5 s per key, all shortest: mastered for this player.
    for (let i = 0; i < 6; i++) for (const c of ['h', 'j', 'k', 'l', 'w', 'b']) d = addRound(d, round([c]), { used: 1, ms: 1500 }, '2026-12-20').data;
    expect(skillView(d, 'w').mastery).toBe(1);
    // One move much slower than the rest is not.
    for (let i = 0; i < 12; i++) d = addRound(d, round(['b']), { used: 1, ms: 4000 }, '2026-12-20').data;
    expect(skillView(d, 'b').mastery).toBeLessThan(0.6);
  });
});

describe('chapter drills (stage 65)', () => {
  it('names the endless moves and edits for a chapter\'s commands', async () => {
    const { drillOf } = await import('./endlessData');
    expect(drillOf(['ge', 'gE', '+', '-', '_', '|'])).toEqual({ moves: ['ge', 'gE', '+', '-'], edits: [] });
    expect(drillOf(['>>', '<<', '<', '>', 'gU', 'gu', 'guu', 'gUU'])).toEqual({ moves: [], edits: ['>>', 'gU'] });
    expect(drillOf(['iw', 'aw', 'i"', 'i(', 'ip'])).toEqual({ moves: [], edits: ['ciw', 'daw', 'ci"', 'ci('] });
    expect(drillOf(['f', 'F', 't', 'T', ';', ',', '1-9'])).toEqual({ moves: ['f', 'F', 't', 'T', 'count'], edits: [] });
    expect(drillOf(['q', '@', '@@'])).toEqual({ moves: [], edits: ['q'] });
  });

  it('pickFocus keeps to the drill\'s moves, open or not', () => {
    const d = emptyEndless();
    const r = rng(9);
    const seen = new Set<string>();
    // Neither has rounds yet: one of them first (not h, the weakest open move).
    for (let i = 0; i < 50; i++) seen.add(pickFocus(d, r, 'move', '2026-12-20', ['gE', '+']));
    const played = addRound(d, { text: ['a b'], start: { line: 0, ch: 0 }, goal: { line: 0, ch: 2 }, best: ['gE'], uses: ['gE'], focus: 'gE' }, { used: 1, ms: 500 }, '2026-12-20').data;
    for (let i = 0; i < 200; i++) seen.add(pickFocus(played, r, 'move', '2026-12-20', ['gE', '+']));
    expect([...seen].sort()).toEqual(['+', 'gE']);
  });
});
