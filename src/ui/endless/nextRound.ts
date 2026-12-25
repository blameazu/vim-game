import { ROUNDS_PER_TEXT, LENGTH_BANDS, makeRound, settled, masteryOf, needsLongText, openCommands, openEdits, pickFocus, type EndlessData, type Round, type Track } from '../../core/endless';
import { DAILY_MOVES, dailyRound } from '../../core/endlessDaily';
import { OWN_TEXTS, editAllowed, makeEditRound, makeTwoPlaceRound, type EditRound, type EditSkill } from '../../core/endlessEdit';
import { makeChoiceRound } from '../../core/endlessChoice';
import { SCREEN_ROWS } from '../../core/motions';
import type { Level } from '../../core/types';
import { LONG_TEXTS, MORE_TEXTS } from '../../levels/endlessTexts';
import { KATA_TEXTS } from '../../levels/kata';
import { t, type Daily, type Playing, type Practice } from './shared';

/** Which round comes next, and the level the editor plays it as. No React and nothing stored here. */

/** How many texts recently used a new one avoids: about 3 sets' worth of text changes. */
const RECENT_TEXTS = 28;

/** Short texts: the kata texts and more (stage 51), so a long session rarely sees one again. */
export const TEXTS = [...KATA_TEXTS, ...MORE_TEXTS];
/** Where a round on a new text starts: its first non-blank character. */
export const firstSpot = (text: readonly string[]) => text.flatMap((l, line) => (l.trim() ? [{ line, ch: l.search(/\S/) }] : []))[0] ?? { line: 0, ch: 0 };

/** A chapter drill (stage 65): its moves and edits, open here or not. */
export interface Drill {
  chapter: number;
  moves: string[];
  edits: EditSkill[];
}

/** The moves a round may use: the open ones, and those of the drill. */
export const movesOf = (d: EndlessData, drill: Drill | null): string[] => (drill ? [...new Set([...openCommands(d), ...drill.moves])] : openCommands(d));
export const editsOf = (d: EndlessData, drill: Drill | null): EditSkill[] => (drill ? [...new Set([...openEdits(d), ...drill.edits])] : openEdits(d));

/** What decides the next round. */
export interface Wishes {
  data: EndlessData;
  random: () => number;
  today: string;
  track: Track;
  daily: Daily | null;
  drill: Drill | null;
  /** The move the player chose to practice. */
  pinned: string | null;
  practice: Practice | null;
  /** How long the rounds are: an index of LENGTH_BANDS. */
  difficulty: number;
  /** A new target was asked for: the cursor does not stay where it is. */
  skip?: boolean;
  /** A move the last round missed. */
  retry?: string | null;
  /** Commands the main path has taught so far: rounds ask for those first (stage 90). */
  learned?: ReadonlySet<string> | undefined;
  /** Moves and edits left out lately on the path (stage 135), in endless names, with the day. */
  weak?: ReadonlyMap<string, string> | undefined;
  /** The player's own texts (stage 104): rounds are made on them instead. */
  own?: readonly (readonly string[])[] | null;
  /** A two-place edit round made ahead (stage 116), taken once; without it the round is made here. */
  twoPlace?: (() => EditRound | null) | undefined;
}

/** Two-place edit rounds (stage 116): with this many edits open, all mastered, this share of rounds. */
const TWO_PLACE_FROM = 6;
const TWO_PLACE_SHARE = 0.4;
/** Of the edit rounds that are not two-place, this share lets the player choose the way (stage 141): about one in seven of all edit rounds either way. */
const CHOICE_SHARE = 0.25;

/**
 * Whether the next edit round may have two places (stage 116): every open edit mastered, no chapter drill or pinned
 * edit. Not on the player's own text yet: its pieces carry their comment mark only in the page.
 */
export function wantsTwoPlace(d: EndlessData, drill: Drill | null, pinned: string | null, own: readonly (readonly string[])[] | null | undefined): boolean {
  const edits = editsOf(d, drill);
  return !drill && !pinned && !own && edits.length >= TWO_PLACE_FROM && edits.every((e) => settled(d, e));
}

/**
 * Whether an edit round may name no command (stage 141): most open edits settled, not all as for two places.
 * A player on day 30 usually has one or two edits still coming along, and the choice is what they need (stage 144).
 */
export function wantsChoice(d: EndlessData, drill: Drill | null, pinned: string | null, own: readonly (readonly string[])[] | null | undefined): boolean {
  const edits = editsOf(d, drill);
  return !drill && !pinned && !own && edits.length >= TWO_PLACE_FROM && edits.filter((e) => settled(d, e)).length >= CHOICE_SETTLED * edits.length;
}
/** Share of the open edits that must be settled before choice rounds come. */
const CHOICE_SETTLED = 0.8;

/** An edit round for the weakest edit move (another open one if no text suits it). */
function nextEdit(prev: Playing | null, { data: d, random, today, drill, pinned, retry, learned, weak, own, twoPlace }: Wishes): Playing {
  const pin = pinned as EditSkill | null;
  const again = (retry ?? null) as EditSkill | null;
  const edits = editsOf(d, drill);
  const among = drill?.edits;
  const first = pin && edits.includes(pin) ? pin : again && edits.includes(again) ? again : (pickFocus(d, random, 'edit', today, among, learned, weak) as EditSkill);
  const order = [first, ...(among && among.length > 0 ? among : edits).filter((e) => e !== first), ...edits.filter((e) => e !== first && !among?.includes(e))];
  // On the player's own text, edits that need texts of their own are asked for last, so they come only when nothing else can.
  const sorted = own ? [...order.filter((e) => !OWN_TEXTS.has(e)), ...order.filter((e) => OWN_TEXTS.has(e))] : order;
  // A player who has mastered every open edit (stage 116): some rounds have two things to fix, in two places.
  // Only then is the random number drawn, so everyone else's rounds stay exactly as they were.
  // In the game the round comes made ahead by the helper (`twoPlace`), so the pause between rounds stays as short.
  // Players who know most edits, now and then (stages 141, 144): a fix with no command named, where they choose
  // the way. Drawn only when two places were not, so two-place rounds stay as they were.
  const two = wantsTwoPlace(d, drill, pin, own);
  const twoDraw = two ? random() : 1;
  if (twoDraw >= TWO_PLACE_SHARE && wantsChoice(d, drill, pin, own) && random() < (two ? CHOICE_SHARE : CHOICE_SHARE * (1 - TWO_PLACE_SHARE))) {
    const r = makeChoiceRound(TEXTS, edits, movesOf(d, drill), random);
    if (r) {
      const uses = r.skill === 'i' ? [] : [r.skill];
      const round: Round = { text: r.text, start: r.start, goal: r.at, target: r.target, best: r.best, uses, focus: r.skill, choice: { ways: r.ways } };
      return { round, onText: 0, long: false, textIndex: 0, ...(prev?.recent ? { recent: prev.recent } : {}), id: (prev?.id ?? 0) + 1, shownAt: performance.now() };
    }
  }
  if (twoDraw < TWO_PLACE_SHARE) {
    const r = twoPlace ? twoPlace() : makeTwoPlaceRound(TEXTS, first, edits, movesOf(d, drill), random);
    if (r && edits.includes(r.skill) && r.also && edits.includes(r.also)) {
      const round: Round = { text: r.text, start: r.start, goal: r.at, target: r.target, best: r.best, uses: [r.skill, r.also], focus: r.skill };
      return { round, onText: 0, long: false, textIndex: 0, ...(prev?.recent ? { recent: prev.recent } : {}), id: (prev?.id ?? 0) + 1, shownAt: performance.now() };
    }
  }
  for (const focus of sorted) {
    const r = makeEditRound(own && !OWN_TEXTS.has(focus) ? own : TEXTS, focus, edits, movesOf(d, drill), random);
    if (!r) continue;
    const round: Round = { text: r.text, start: r.start, goal: r.at, target: r.target, best: r.best, uses: [r.skill], focus };
    return { round, onText: 0, long: false, textIndex: 0, ...(prev?.recent ? { recent: prev.recent } : {}), id: (prev?.id ?? 0) + 1, shownAt: performance.now() };
  }
  // Every text suits x; this is not reached.
  throw new Error('no edit round');
}

export function nextRound(prev: Playing | null, wishes: Wishes): Playing {
  const { data: d, random, today, daily, drill, pinned: pin, practice, skip } = wishes;
  const retry = wishes.retry ?? null;
  if (daily) return { round: dailyRound(daily.date, daily.marks.length), onText: 0, long: false, textIndex: 0, id: (prev?.id ?? 0) + 1, shownAt: performance.now() };
  if (wishes.track === 'edit') return nextEdit(prev, wishes);
  const moves = movesOf(d, drill);
  // Practicing the keys themselves: a move the player knows best, so only speed matters.
  const known = practice?.kind === 'keys' ? Object.entries(masteryOf(d, 'move')).sort((a, b) => b[1] - a[1])[0]?.[0] : undefined;
  const own = wishes.own ?? null;
  // The player's own texts are short: half-screen moves have nowhere to go there (stage 104).
  const fits = (c: string) => !own || !needsLongText(c, moves);
  const among = own ? (drill?.moves ?? moves).filter(fits) : drill?.moves;
  const chosen = pin && moves.includes(pin) ? pin : known && moves.includes(known) ? known : retry && moves.includes(retry) ? retry : pickFocus(d, random, 'move', today, among, wishes.learned, wishes.weak);
  const focus = fits(chosen) ? chosen : pickFocus(d, random, 'move', today, among, wishes.learned, wishes.weak);
  // Half-screen moves need a text longer than the window; other moves stay on the long text until it changes anyway.
  const long = !own && (needsLongText(focus, moves) || (!!prev?.long && !prev.round.target && prev.onText + 1 < ROUNDS_PER_TEXT));
  const texts = own ?? (long ? LONG_TEXTS : TEXTS);
  const changeText = !prev || prev.long !== long || !!prev.round.target || prev.onText + 1 >= ROUNDS_PER_TEXT;
  // A new text is one not used lately (stage 101): picked from all of them, a few kept coming back within three sets.
  const key = (i: number) => (long ? 1000 + i : i);
  const recent = prev?.recent ?? [];
  const fresh = texts.map((_, i) => i).filter((i) => !recent.includes(key(i)) && !(prev && prev.long === long && i === prev.textIndex));
  let textIndex = prev && !changeText ? prev.textIndex : fresh.length > 0 ? fresh[Math.floor(random() * fresh.length)]! : Math.floor(random() * texts.length);
  if (changeText && prev && prev.long === long && textIndex === prev.textIndex) textIndex = (textIndex + 1) % texts.length;
  // Own texts may be few: half of them are kept out, not 28.
  const keep = own ? Math.floor(texts.length / 2) : RECENT_TEXTS;
  const kept = changeText ? (keep > 0 ? [...recent, key(textIndex)].slice(-keep) : []) : recent;
  const text = texts[textIndex]!;
  // The cursor stays where the last round ended, unless the text changed or the round was skipped.
  const start = prev && !changeText && !skip ? prev.round.goal : firstSpot(text);
  // Practicing the first look: short rounds; the stops in a path: long ones.
  const band = LENGTH_BANDS[practice?.kind === 'think' ? 0 : practice?.kind === 'pause' ? LENGTH_BANDS.length - 1 : wishes.difficulty];
  const round = makeRound(text, start, moves, focus, random, 5, band) ?? makeRound(text, { line: 0, ch: 0 }, moves, focus, random)!;
  return { round, onText: changeText ? 0 : prev!.onText + 1, long, textIndex, recent: kept, id: (prev?.id ?? 0) + 1, shownAt: performance.now() };
}

/** The round as the editor plays it. */
export function levelOf({ round: r, id }: Playing, d: EndlessData, drill: Drill | null, daily: boolean): Level {
  const base = {
    id: `endless-${id}`,
    version: 1,
    chapter: 0,
    title: { en: t.title },
    intro: [],
    newCommands: [],
    text: [...r.text],
    start: r.start,
    scroll: r.text.length > SCREEN_ROWS,
    allowed: r.target ? editAllowed(editsOf(d, drill), movesOf(d, drill)) : daily ? [...DAILY_MOVES] : movesOf(d, drill),
    recommended: { keys: r.best, reason: { en: '' } },
    best: { keys: r.best, proven: true },
    hints: [{ en: '' }, { en: '' }] as [{ en: string }, { en: string }],
  };
  return r.target ? { ...base, kind: 'edit', target: [...r.target] } : { ...base, kind: 'move', goals: [r.goal] };
}
