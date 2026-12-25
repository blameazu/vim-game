import { describe, expect, it } from 'vitest';
import { EDIT_LADDER, LADDER, emptyEndless } from '../../core/endless';
import { OWN_TEXTS, setOwnMark } from '../../core/endlessEdit';
import { prepareOwnText } from '../../core/ownText';
import { rng } from '../../levels/kata';
import { nextRound, type Wishes } from './nextRound';
import type { Playing } from './shared';

const RAW = `function total(items) {
  let sum = 0;
  for (const it of items) sum += it.price * it.qty;
  return sum;
}

// prices are in cents
export function format(cents) {
  const whole = Math.floor(cents / 100);
  return "$" + whole + "." + String(cents % 100).padStart(2, "0");
}
`;

describe("rounds on the player's own text (stage 104)", () => {
  const own = prepareOwnText(RAW);
  if ('problem' in own) throw new Error(own.problem);
  setOwnMark(own.chunks, own.mark);
  const wishes = (track: 'move' | 'edit', random: () => number): Wishes => ({
    data: { ...emptyEndless(), open: LADDER.length, editOpen: EDIT_LADDER.length },
    random,
    today: '2026-12-24',
    track,
    daily: null,
    drill: null,
    pinned: null,
    practice: null,
    difficulty: 1,
    own: own.chunks,
  });
  const onOwn = (text: readonly string[]) => own.chunks.some((c) => c.join('\n') === text.join('\n'));

  it('makes move rounds only on it, and never asks for half screens there', () => {
    const random = rng(3);
    let p: Playing | null = null;
    for (let i = 0; i < 40; i++) {
      p = nextRound(p, wishes('move', random));
      expect(onOwn(p.round.text)).toBe(true);
      expect(['<C-d>', '<C-u>']).not.toContain(p.round.focus);
    }
  });

  it('makes edit rounds on it, with edits that need texts of their own only when nothing else works', () => {
    const random = rng(5);
    let p: Playing | null = null;
    for (let i = 0; i < 30; i++) {
      p = nextRound(p, wishes('edit', random));
      expect(OWN_TEXTS.has(p.round.focus as never)).toBe(false);
      expect(onOwn(p.round.text) || onOwn(p.round.target!)).toBe(true);
    }
  });
});

describe('edit rounds for a player who has mastered every edit (stage 116)', () => {
  const full = Array.from({ length: 12 }, () => ({ e: 1, t: 300 }));
  const base = { ...emptyEndless(), open: LADDER.length, editOpen: EDIT_LADDER.length };
  const mastered = { ...base, skills: Object.fromEntries(EDIT_LADDER.map((c) => [c, full])) };
  const wishes = (data: typeof base, random: () => number): Wishes => ({ data, random, today: '2026-12-24', track: 'edit', daily: null, drill: null, pinned: null, practice: null, difficulty: 1 });
  const play = (data: typeof base, seed: number, n: number) => {
    const random = rng(seed);
    let p: Playing | null = null;
    const rounds = [];
    for (let i = 0; i < n; i++) rounds.push((p = nextRound(p, wishes(data, random))).round);
    return rounds;
  };
  const twoPlaces = (r: { text: readonly string[]; target?: readonly string[] }) => r.text.filter((l, j) => l !== r.target![j]).length === 2 && r.text.length === r.target!.length;

  it('sometimes asks for two fixes in two places, and the round practices both', () => {
    const rounds = play(mastered, 9, 60);
    const two = rounds.filter((r) => r.uses.length === 2);
    expect(two.length).toBeGreaterThan(8);
    expect(two.length).toBeLessThan(50);
    for (const r of two) expect(twoPlaces(r), r.text.join('\n')).toBe(true);
  });

  it('now and then names no command and lets them choose (stage 141)', () => {
    const choice = play(mastered, 9, 60).filter((r) => r.choice);
    expect(choice.length).toBeGreaterThan(3);
    expect(choice.length).toBeLessThan(25);
    for (const r of choice) expect(r.choice!.ways.length).toBeGreaterThanOrEqual(2);
  });

  it('gives a player still learning one edit no two-place rounds, but choice rounds still (stage 144)', () => {
    const learning = { ...mastered, skills: { ...mastered.skills, x: [{ e: 0.4, t: 900 }] } };
    const rounds = play(learning, 9, 60);
    for (const r of rounds) expect(r.uses.length).toBeLessThanOrEqual(1);
    expect(rounds.some((r) => r.choice)).toBe(true);
  });

  it('gives a player still learning several edits exactly the rounds of before', () => {
    const skills = { ...mastered.skills };
    for (const c of EDIT_LADDER.slice(0, 8)) skills[c] = [{ e: 0.4, t: 900 }];
    for (const r of play({ ...mastered, skills }, 9, 30)) {
      expect(r.uses).toHaveLength(1);
      expect(r.choice).toBeUndefined();
    }
  });
});
