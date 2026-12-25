import { describe, expect, it } from 'vitest';
import { SET_ROUNDS, emptyEndless, emptySession, startDifficulty, type Round } from '../../core/endless';
import { DAILY_ROUNDS } from '../../core/endlessDaily';
import { endRound, type Before, type RoundPlayed } from './roundEnd';

const round: Round = { text: ['one two three'], start: { line: 0, ch: 0 }, goal: { line: 0, ch: 8 }, best: ['w', 'w'], uses: ['w'], focus: 'w' };
const played = (keys: string[]): RoundPlayed => ({ round, keys, times: keys.map((_, i) => 300 * (i + 1)), used: keys.length, ms: 1000 });
const before: Before = {
  data: { ...emptyEndless(), open: 5 },
  today: '2026-12-24',
  mode: 'endless',
  session: emptySession(),
  difficulty: startDifficulty(),
  daily: null,
  drill: null,
  pinned: null,
  practice: null,
  retried: null,
  set: { stats: emptySession(), mastery: {} },
  timings: [],
};

describe('a finished round', () => {
  it('counts, and sounds higher with the streak', () => {
    const first = endRound(played(['w', 'w']), before);
    expect(first.session).toMatchObject({ rounds: 1, streak: 1 });
    expect(first.sounds).toEqual([{ kind: 'hit', step: 0 }]);
    expect(first.setEnd).toBeNull();
    const second = endRound(played(['w', 'w']), { ...before, data: first.data, session: first.session });
    expect(second.sounds).toEqual([{ kind: 'hit', step: 1 }]);
    expect(before.data.totalRounds).toBe(0);
  });

  it('sounds different after wasted keys, and when the move that went wrong is right', () => {
    const keys = 'llllllll'.split('');
    expect(endRound(played(keys), before).sounds).toEqual([{ kind: 'reached' }]);
    expect(endRound(played(['w', 'w']), { ...before, retried: 'w' }).sounds).toEqual([{ kind: 'gotIt' }]);
    expect(endRound(played(keys), { ...before, retried: 'w' }).sounds).toEqual([{ kind: 'reached' }]);
  });

  it('asks again for a move it missed, but not twice in a row and not when a move is pinned', () => {
    const keys = 'llllllll'.split('');
    expect(endRound(played(keys), before).retry).toBe('w');
    expect(endRound(played(keys), { ...before, retried: 'w' }).retry).toBeNull();
    expect(endRound(played(keys), { ...before, pinned: 'j' }).retry).toBeNull();
  });

  it('ends a set with its own sound in place of the target sound', () => {
    let state = before;
    let after = endRound(played(['w', 'w']), state);
    for (let i = 1; i < SET_ROUNDS; i++) {
      expect(after.setEnd).toBeNull();
      state = { ...state, data: after.data, session: after.session, timings: after.timings };
      after = endRound(played(['w', 'w']), state);
    }
    expect(after.setEnd).toMatchObject({ rounds: SET_ROUNDS, accuracy: 100 });
    expect(after.sounds.some((s) => s.kind === 'hit')).toBe(false);
  });

  it('keeps the daily set once its last round is done', () => {
    const daily = { date: '2026-12-24', vs: 10, marks: Array.from({ length: DAILY_ROUNDS - 1 }, () => true) };
    const after = endRound(played(['w', 'l', 'h', 'w']), { ...before, mode: 'daily', daily });
    expect(after.daily?.marks.at(-1)).toBe(false);
    expect(after.dailyEnd).toMatchObject({ date: '2026-12-24', vs: 10 });
    expect(after.data.dailySets['2026-12-24']).toBeDefined();
    expect(after.setEnd).toBeNull();
  });
});

describe('a set on the player\'s own text (stage 104)', () => {
  it('ends like any set, but is not the fastest set', () => {
    let b: Before = { ...before, own: true };
    let after = endRound(played(['w', 'w']), b);
    for (let i = 1; i < SET_ROUNDS; i++) {
      b = { ...b, data: after.data, session: after.session, timings: after.timings };
      after = endRound(played(['w', 'w']), b);
    }
    expect(after.setEnd).not.toBeNull();
    expect(after.setEnd!.record).toBe(false);
    expect(after.data.bestSet).toEqual({});
    // The moves were practiced all the same.
    expect(after.data.skills.w?.length).toBeGreaterThan(0);
  });
});

describe('what a set end says (stage 144)', () => {
  const slow = (keys: string[]): RoundPlayed => ({ round, keys, times: keys.map((_, i) => 4000 + 300 * i), used: keys.length, ms: 4000 + 300 * keys.length });
  const playSet = (b: Before, one: (i: number) => RoundPlayed) => {
    let state = b;
    let after = endRound(one(0), state);
    for (let i = 1; i < SET_ROUNDS; i++) {
      state = { ...state, data: after.data, session: after.session, timings: after.timings };
      after = endRound(one(i), state);
    }
    return after.setEnd!;
  };

  it('gives a pace tip once a visit, not at every set end', () => {
    const first = playSet(before, () => slow(['w', 'w']));
    expect(first.advice?.kind).not.toBe('weakest');
    const kind = first.advice!.kind as 'think';
    const again = playSet({ ...before, tipsGiven: [kind] }, () => slow(['w', 'w']));
    expect(again.advice?.kind).not.toBe(kind);
  });

  it('does not name the same move as most improved and as the one to work on', () => {
    const end = playSet(before, (i) => played(i % 3 === 0 ? ['w', 'l', 'h', 'w'] : ['w', 'w']));
    const named = [end.improved?.command, end.faster?.command];
    if (end.advice?.kind === 'weakest') expect(named).not.toContain(end.advice.command);
  });
});
