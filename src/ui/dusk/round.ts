import { LENGTH_BANDS, LONG_MOVES, makeRound, pickFocus, type EndlessData, type Round } from '../../core/endless';
import { bandOf, type Known, type Road } from '../../core/dusk';
import { editAllowed, makeEditRound, type EditSkill } from '../../core/endlessEdit';
import { SCREEN_ROWS } from '../../core/motions';
import type { Level, Pos } from '../../core/types';
import { LONG_TEXTS } from '../../levels/endlessTexts';
import { TEXTS, firstSpot } from '../endless/nextRound';

/** The next target of a run, and the level the editor plays it as. No React and nothing stored here. */

export interface Wish {
  data: EndlessData;
  known: Known;
  road: Road;
  /** Its number, from 0: later roads have longer paths. */
  n: number;
  today: string;
  random: () => number;
  /** A command the last target missed: asked again when this road is about it. */
  retry?: string | null;
  /** Texts used in this run: not again while there are others. */
  seen: Set<readonly string[]>;
}

const pickText = (texts: readonly (readonly string[])[], { seen, random }: Wish) => {
  const fresh = texts.filter((t) => !seen.has(t));
  const list = fresh.length > 0 ? fresh : texts;
  const text = list[Math.floor(random() * list.length)]!;
  seen.add(text);
  return text;
};

/** `prev`: the last target on this road. The cursor goes on from there; a given-up one starts on a new text. */
export function nextTarget(prev: Round | null, wish: Wish): Round {
  const { data, known, road, n, today, random } = wish;
  const again = wish.retry && road.commands.includes(wish.retry) ? wish.retry : null;
  const focus = again ?? pickFocus(data, random, road.kind, today, road.commands);
  if (road.kind === 'edit') {
    const order = [focus, ...road.commands.filter((c) => c !== focus), 'x'] as EditSkill[];
    for (const skill of order) {
      const r = makeEditRound(TEXTS, skill, known.edits as EditSkill[], known.moves, random);
      if (r) return { text: r.text, start: r.start, goal: r.at, target: r.target, best: r.best, uses: [r.skill], focus: skill };
    }
  }
  // One text for the whole road, so the eye stays in it. Half screens need a long one.
  const text = prev && !prev.target ? prev.text : pickText(road.commands.some((c) => LONG_MOVES.has(c)) ? LONG_TEXTS : TEXTS, wish);
  const start: Pos = prev && !prev.target ? prev.goal : firstSpot(text);
  const band = LENGTH_BANDS[bandOf(n)];
  const round = makeRound(text, start, known.moves, focus, random, 5, band) ?? makeRound(text, { line: 0, ch: 0 }, known.moves, focus, random);
  return round ?? nextTarget(null, { ...wish, retry: null });
}

/** The target as the editor plays it. */
export function levelFor(r: Round, id: number, known: Known, title: string): Level {
  const base = {
    id: `dusk-${id}`,
    version: 1,
    chapter: 0,
    title: { en: title },
    intro: [],
    newCommands: [],
    text: [...r.text],
    start: r.start,
    scroll: r.text.length > SCREEN_ROWS,
    allowed: r.target ? editAllowed(known.edits as EditSkill[], known.moves) : known.moves,
    recommended: { keys: r.best, reason: { en: '' } },
    best: { keys: r.best, proven: !r.target },
    hints: [{ en: '' }, { en: '' }] as [{ en: string }, { en: string }],
  };
  return r.target ? { ...base, kind: 'edit', target: [...r.target] } : { ...base, kind: 'move', goals: [r.goal] };
}
