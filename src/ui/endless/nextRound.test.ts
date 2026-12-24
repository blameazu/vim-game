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
