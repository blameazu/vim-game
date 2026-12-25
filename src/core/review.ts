import type { LevelInfo, PlayMode, PlayRecord } from './types';
import { setReviewCard, type ReviewCard, type SaveData } from './storage';
import { commandsUsed, missedCommands, splitCommands } from './commands';
import { COMEBACK_DAYS } from './comeback';
import { addDays, dayNumber, utcDate } from './daily';
import { drillOf } from './endlessData';
import { freshId, hasFresh } from './fresh';
import { goodUses } from './growth';
import { pathDone } from './optional';
import { parOf } from './scoring';

/** Days to wait after a good practice, per Leitner box. */
export const INTERVALS = [1, 3, 7, 14, 30] as const;
export const MAX_BOX = INTERVALS.length - 1;
/** Reviews a day: a list that can be finished, not one that fills up again. */
export const REVIEWS_A_DAY = 3;

/** Longest recommended path of a level that takes over a review from the teaching level. */
const MIXED_KEYS = 14;

/** After the path, a review may be a longer text that asks for several waiting commands at once. */
const ROUND_UP_KEYS = 24;
/** The longest wait for a card in the last box: it doubles each time the command is still known. */
const LONGEST_WAIT = 120;
/** The wait a card was given. */
const waitOf = (card: ReviewCard): number => dayNumber(card.due) - dayNumber(card.last.slice(0, 10));

/** Commands never worth a review card: too basic, or typing rather than a technique. */
const SKIP = new Set(['h', 'j', 'k', 'l', 'i', 'u', '<Esc>', ':', ':wq']);

/** A learned command nobody asked for in this many days comes back as a review, with or without mistakes. */
export const FADE_DAYS = 7;
/** Box of the first card for a command remembered after FADE_DAYS or more. */
const REMEMBERED_BOX = 2;
/** From this box on, a review does not say which command it is about. */
const BLIND_BOX = 1;

export interface Weakness {
  command: string;
  /** Finished plays where the recommended path used it and the player did not. */
  misses: number;
  /** The most recent such play. */
  lastLevelId: string;
  lastAt: string;
}

/**
 * Commands the player keeps leaving out: in finished plays, commands the
 * recommended path uses that the player never pressed. `since` gives the time from which a command's misses count.
 */
export function weaknesses(save: SaveData, levelById: (id: string) => LevelInfo | undefined, since?: (command: string) => string | undefined): Map<string, Weakness> {
  const out = new Map<string, Weakness>();
  for (const r of save.records) {
    if (!r.completed) continue;
    const level = levelById(r.levelId);
    if (!level || level.version !== r.levelVersion) continue;
    // Another sensible way leaves commands out on purpose.
    if (r.totalKeys <= parOf(level)) continue;
    for (const c of missedCommands(commandsUsed(r), level.recommended.keys, 3)) {
      if (SKIP.has(c) || r.startedAt <= (since?.(c) ?? '')) continue;
      const w = out.get(c) ?? { command: c, misses: 0, lastLevelId: r.levelId, lastAt: r.startedAt };
      w.misses++;
      if (r.startedAt >= w.lastAt) {
        w.lastAt = r.startedAt;
        w.lastLevelId = r.levelId;
      }
      out.set(c, w);
    }
  }
  return out;
}

/** The names a level's new commands have in splitCommands. */
const namesOf = (keys: string): string[] => keys.split(' ').map((c) => (c === '1-9' ? 'count' : c));
const introduced = (l: LevelInfo): string[] => l.newCommands.flatMap((c) => namesOf(c.keys));

/**
 * Commands the player did with the full hint (the second one shows the keys), and not on a later day
 * without it: the level that teaches them, or a level that mixes its chapter's commands.
 */
function hinted(save: SaveData, levels: readonly LevelInfo[], levelById: (id: string) => LevelInfo | undefined): Map<string, { levelId: string; at: string }> {
  const out = new Map<string, { levelId: string; at: string }>();
  for (const r of save.records) {
    const level = levelById(r.levelId);
    if (!level || level.version !== r.levelVersion) continue;
    if (r.hintsUsed >= 2) {
      const topic = new Set(level.newCommands.length > 0 ? introduced(level) : levels.filter((l) => l.chapter === level.chapter).flatMap(introduced));
      for (const c of new Set(splitCommands(level.recommended.keys).flatMap((u) => u.parts))) if (topic.has(c) && !SKIP.has(c)) out.set(c, { levelId: r.levelId, at: r.startedAt });
    } else if (r.completed && r.hintsUsed === 0) {
      for (const c of commandsUsed(r)) if ((out.get(c)?.at.slice(0, 10) ?? '9') < r.startedAt.slice(0, 10)) out.delete(c);
    }
  }
  return out;
}

/**
 * New commands of a level (as `keys` writes them) that a shorter way needed and the player has not used in any play kept:
 * finished without them, so home must not say they were learned (stage 139).
 */
export function neverUsed(save: SaveData, levels: readonly LevelInfo[]): (keys: string) => boolean {
  const byId = new Map(levels.map((l) => [l.id, l]));
  const missed = weaknesses(save, (id) => byId.get(id));
  const used = new Set(missed.size ? save.records.filter((r) => r.completed).flatMap((r) => [...commandsUsed(r)]) : []);
  return (keys) => namesOf(keys).every((c) => missed.has(c) && !used.has(c));
}

export type ReviewReason =
  | { kind: 'missed'; misses: number; levelId: string }
  /** Finished, or tried, with the hint that shows the keys. */
  | { kind: 'hinted'; levelId: string }
  /** `drilled`: it went well in endless practice since; the review asks for it in an edit (stage 135). */
  | { kind: 'due'; daysSince: number; box: number; drilled?: true }
  /** Learned, and not used since then on a level (`drilled`: only in endless practice). */
  | { kind: 'rusty'; daysSince: number; drilled?: true };

export interface ReviewItem {
  command: string;
  /** A short level whose recommended path uses the command. */
  levelId: string;
  reason: ReviewReason;
  /** Passed before: this time the player has to know which command it takes. */
  blind?: true;
}

export const reviewMode = (item: ReviewItem): PlayMode => ({ kind: 'review', command: item.command, ...(item.blind ? { blind: true } : {}) });

/** The level introduces the command. */
export const teaches = (l: LevelInfo, command: string) =>
  l.newCommands.some((c) => c.keys.split(' ').includes(command) || (command === 'count' && c.keys === '1-9'));

/**
 * Levels whose recommended path uses a command. Levels that teach it come first,
 * then levels that teach nothing new, then levels that teach another command
 * (practicing `b` on the Visual-mode level would mostly be about `v`); shortest
 * first within each.
 */
export function practiceLevels(levels: readonly LevelInfo[], command: string): LevelInfo[] {
  const focus = (l: LevelInfo) => (teaches(l, command) ? 0 : l.newCommands.length === 0 ? 1 : 2);
  return levels
    .filter((l) => splitCommands(l.recommended.keys).some((c) => c.parts.includes(command)))
    .sort((a, b) => focus(a) - focus(b) || a.recommended.keys.length - b.recommended.keys.length);
}

/** Reviews done today, whatever they earned. Cards moved by the same play share its time and count once. */
export const reviewedToday = (save: SaveData, today: string): number =>
  new Set(Object.values(save.review).map((c) => c.last).filter((last) => last.slice(0, 10) === today)).size;

/** The last day each command was used in a finished play, or used well (that evidence outlives old records). */
function lastUses(save: SaveData): Map<string, string> {
  const out = new Map<string, string>();
  for (const [c, uses] of Object.entries(save.growth.uses)) for (const u of uses) if (u.slice(-10) > (out.get(c) ?? '')) out.set(c, u.slice(-10));
  for (const r of save.records) {
    if (!r.completed) continue;
    const date = r.startedAt.slice(0, 10);
    for (const p of commandsUsed(r)) if (date > (out.get(p) ?? '')) out.set(p, date);
  }
  return out;
}

/** The last day a command went well in endless practice, which has its own names for edits (`dw` for `d`). */
function wentWellOn(elsewhere: Readonly<Record<string, string>>, command: string): string {
  const d = drillOf([command]);
  return [command, ...d.moves, ...d.edits].map((c) => elsewhere[c] ?? '').sort().at(-1)!;
}

/**
 * The last day each command was used well on a level that does not teach it, nor in its own review: nobody asked
 * for it there, so the player thought of it themselves (stage 111). A play from a clock that was ahead does not count:
 * until its day had come, the command would never be asked for.
 */
function thoughtOf(save: SaveData, levelById: (id: string) => LevelInfo | undefined, today: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const r of save.records) {
    if (r.hintsUsed > 0) continue;
    const asked = r.mode?.kind === 'review' ? r.mode.command : null;
    const level = levelById(r.levelId);
    if (!level) continue;
    const date = r.startedAt.slice(0, 10);
    if (date > today) continue;
    for (const c of goodUses(r, level)) if (c !== asked && date > (out.get(c) ?? '') && !teaches(level, c)) out.set(c, date);
  }
  return out;
}

/**
 * Commands left out lately on levels or reviews, with the day of the latest miss: the same ones a "missed" review
 * would ask for, without those used well unasked since (stage 111). Endless practice asks for them more (stage 135).
 */
export function missedLately(save: SaveData, levelById: (id: string) => LevelInfo | undefined, today: string): Map<string, string> {
  const thought = thoughtOf(save, levelById, today);
  const out = new Map<string, string>();
  for (const w of weaknesses(save, levelById, (command) => save.review[command]?.last).values()) {
    const day = w.lastAt.slice(0, 10);
    if ((thought.get(w.command) ?? '') > day || day > today) continue;
    out.set(w.command, day);
  }
  return out;
}

/** The same in endless practice's names (`dw` for `d`); commands it has no rounds for are left out. */
export function missedForEndless(missed: ReadonlyMap<string, string>): Map<string, string> {
  const out = new Map<string, string>();
  for (const [command, day] of missed) {
    const d = drillOf([command]);
    for (const c of [...d.moves, ...d.edits]) if (day > (out.get(c) ?? '')) out.set(c, day);
  }
  return out;
}

/** Of a day's reviews, how many may be for commands left out lately, while others wait (stage 111). */
const MISSED_A_DAY = 1;

/** How many of today's reviews were for a command that had been left out since its review before. */
function missedDoneToday(save: SaveData, levelById: (id: string) => LevelInfo | undefined, today: string): number {
  const reviews = save.records.filter((r) => r.completed && r.mode?.kind === 'review');
  const commandOf = (r: PlayRecord) => (r.mode?.kind === 'review' ? r.mode.command : '');
  const done = new Map(reviews.filter((r) => r.startedAt.slice(0, 10) === today).map((r) => [commandOf(r), r] as const));
  let n = 0;
  for (const [command, r] of done) {
    const before = reviews.filter((x) => commandOf(x) === command && x.startedAt.slice(0, 10) < today).at(-1)?.startedAt ?? '';
    const records = save.records.filter((x) => x.startedAt > before && x.startedAt < r.startedAt);
    if (weaknesses({ ...save, records }, levelById).has(command)) n++;
  }
  return n;
}

/** For a player back after a break: how long it was, and the level they will go on with. */
export interface Comeback {
  daysAway: number;
  next?: LevelInfo;
}

/**
 * What to practice today, at most `max` items (by default what is left of today's reviews).
 * - Commands missed again after their last practice (or never practiced), the most often missed first.
 *   One a day while others wait (stage 111): someone who learns new levels every day leaves something out
 *   every day, and these alone filled the list for weeks.
 * - Then by how late they are for their own waiting time: practiced commands whose card is due, commands
 *   done with the full hint on an earlier day, and learned commands not used for FADE_DAYS.
 * Using a command well on a level that does not teach it is practice too: it settles a miss from an earlier
 * day, and a due card waits for its days again.
 * After a break: what the next level needs, then missed, hinted, due and forgotten ones, the latest learned first.
 * `levels` are the levels the player may open; practice uses the shortest one.
 */
export function reviewQueue(
  save: SaveData,
  levels: readonly LevelInfo[],
  levelById: (id: string) => LevelInfo | undefined,
  today: string,
  back?: Comeback | null,
  max = REVIEWS_A_DAY - reviewedToday(save, today),
  /** When each command last went well in endless practice (stage 75): that is practice too. */
  elsewhere: Readonly<Record<string, string>> = {},
): ReviewItem[] {
  if (max <= 0) return [];
  const away = !!back && back.daysAway >= COMEBACK_DAYS;
  const items: (ReviewItem & { rank: number; late: number })[] = [];
  const pick = (command: string, avoid?: string) => {
    const options = practiceLevels(levels, command);
    const first = options[0];
    // Another level than last time, unless the first one teaches the command and the other does not.
    const other = options.find((l) => l.id !== avoid);
    return (first && other && teaches(first, command) && !teaches(other, command) ? first : (other ?? first))?.id;
  };
  // After two good reviews the player knows the teaching level by heart: use the command somewhere else,
  // on a short level that mixes commands, or else on a second text made for reviews.
  const pickMixed = (command: string) => {
    const options = practiceLevels(levels, command);
    const mixed = options.find((l) => l.newCommands.length === 0 && l.recommended.keys.length <= MIXED_KEYS);
    const second = options.find((l) => teaches(l, command) && hasFresh(l.id));
    return mixed?.id ?? (second ? freshId(second.id) : pick(command));
  };
  const thought = thoughtOf(save, levelById, today);
  // Only what was left out since the last practice counts: a slip of weeks ago must not bring a command back first for ever.
  for (const w of weaknesses(save, levelById, (command) => save.review[command]?.last).values()) {
    if ((thought.get(w.command) ?? '') > w.lastAt.slice(0, 10)) continue;
    const levelId = pick(w.command, w.lastLevelId);
    if (!levelId) continue;
    items.push({ command: w.command, levelId, reason: { kind: 'missed', misses: w.misses, levelId: w.lastLevelId }, rank: 1000 + w.misses, late: 0 });
  }
  const days = (from: string) => Math.max(0, dayNumber(today) - dayNumber(from.slice(0, 10)));
  for (const [command, { levelId: at, at: when }] of hinted(save, levels, levelById)) {
    // The same day it is still in the fingers, not in the head.
    if (when.slice(0, 10) >= today || when <= (save.review[command]?.last ?? '') || items.some((i) => i.command === command)) continue;
    const levelId = pick(command);
    if (levelId) items.push({ command, levelId, reason: { kind: 'hinted', levelId: at }, rank: 900, late: days(when) });
  }
  for (const [command, card] of Object.entries(save.review)) {
    if (card.due > today || items.some((i) => i.command === command)) continue;
    const since = card.last.slice(0, 10);
    const thoughtOn = thought.get(command) ?? '';
    const drilledOn = wentWellOn(elsewhere, command);
    // Thought of unasked on a level: a real choice, so the card waits its days again.
    if (thoughtOn > since && dayNumber(today) - dayNumber(thoughtOn) < waitOf(card)) continue;
    // Quick single moves in endless practice do not show the player picks the command in an edit: they put the
    // review off by one more wait at most, never for good (stage 135).
    const drilled = drilledOn > since;
    if (drilled && dayNumber(today) - dayNumber(drilledOn) < waitOf(card) && dayNumber(today) < dayNumber(card.due) + waitOf(card)) continue;
    // The warm-up after a break names its commands, where they were taught (stage 149).
    const blind = card.box >= BLIND_BOX && !away;
    const levelId = card.box >= 2 && !away ? pickMixed(command) : pick(command);
    if (!levelId) continue;
    const daysSince = days(card.last);
    items.push({ command, levelId, reason: { kind: 'due', daysSince, box: card.box, ...(drilled ? { drilled } : {}) }, ...(blind ? { blind } : {}), rank: 500 + Math.min(daysSince, 399), late: daysSince - waitOf(card) });
  }
  const used = lastUses(save);
  const finished = levels.filter((l) => save.best[l.id]);
  [...new Set(finished.flatMap(introduced))].forEach((command, i) => {
    if (SKIP.has(command) || save.review[command] || items.some((it) => it.command === command)) return;
    const usedOn = used.get(command) ?? '';
    const drilledOn = wentWellOn(elsewhere, command);
    // Endless practice puts it off by FADE_DAYS at most after its last use in an edit (stage 135).
    const last = usedOn ? [usedOn, [drilledOn, addDays(usedOn, FADE_DAYS)].sort()[0]!].sort().at(-1)! : drilledOn;
    // A save with results but no dates says nothing about when, except after a break.
    if (!last && !away) return;
    const daysSince = last ? dayNumber(today) - dayNumber(last) : back!.daysAway;
    const levelId = practiceLevels(finished, command)[0]?.id;
    const drilled = !!usedOn && drilledOn > usedOn;
    if (daysSince >= (away ? COMEBACK_DAYS : FADE_DAYS) && levelId) items.push({ command, levelId, reason: { kind: 'rusty', daysSince, ...(drilled ? { drilled } : {}) }, rank: away ? i : Math.min(daysSince, 499), late: daysSince - FADE_DAYS });
  });
  if (away) {
    const needed = new Set(back!.next ? splitCommands(back!.next.recommended.keys).flatMap((c) => c.parts) : []);
    for (const it of items) if (needed.has(it.command)) it.rank += 2000;
  }
  const inOrder = [...items].sort((a, b) => b.rank - a.rank || a.command.localeCompare(b.command));
  const list = away ? inOrder : shareOut(inOrder, missedDoneToday(save, levelById, today));
  if (!away && pathDone(levels, save)) roundUp(list, finished);
  // One play of a level practices everything in it: f and F on the same level are one review, not two.
  const levelIds = new Set<string>();
  const once = list.filter((it) => !levelIds.has(it.levelId) && !!levelIds.add(it.levelId));
  return once.slice(0, max).map(({ rank: _rank, late: _late, ...i }) => i);
}

/**
 * After the day's reviews, one more for a player who asks (stage 113): what is late the longest, and what was
 * left out lately only when nothing else is due. Never a command or a level already reviewed today.
 */
export function oneMore(
  save: SaveData,
  levels: readonly LevelInfo[],
  levelById: (id: string) => LevelInfo | undefined,
  today: string,
  back?: Comeback | null,
  elsewhere: Readonly<Record<string, string>> = {},
): ReviewItem | null {
  if (reviewedToday(save, today) < REVIEWS_A_DAY) return null;
  const played = new Set(save.records.filter((r) => r.mode?.kind === 'review' && r.startedAt.slice(0, 10) === today).map((r) => r.levelId));
  const due = reviewQueue(save, levels, levelById, today, back, Infinity, elsewhere).filter(
    (i) => save.review[i.command]?.last.slice(0, 10) !== today && !played.has(i.levelId),
  );
  return due.find((i) => i.reason.kind !== 'missed') ?? due[0] ?? null;
}

const partsOf = (l: LevelInfo): Set<string> => new Set(splitCommands(l.recommended.keys).flatMap((c) => c.parts));

/**
 * At the end of the path everything is learned and one review per command never ends (stage 121): 110 commands
 * at 3 a day. So a command that is still known goes on a text that asks for as many waiting ones as possible,
 * and what an earlier text of the list asks for is not listed again. Changes the list.
 */
function roundUp(list: ReviewItem[], levels: readonly LevelInfo[]): void {
  const waiting = new Set(list.map((i) => i.command));
  const mixed = levels.filter((l) => l.newCommands.length === 0 && l.recommended.keys.length <= ROUND_UP_KEYS).map((l) => ({ id: l.id, parts: partsOf(l), keys: l.recommended.keys.length }));
  const kept: ReviewItem[] = [];
  const covered = new Set<string>();
  for (const item of list) {
    if (covered.has(item.command)) continue;
    // What went wrong lately is practiced where it is taught, on its own.
    const known = item.reason.kind === 'rusty' || (item.reason.kind === 'due' && item.reason.box >= BLIND_BOX);
    let best: (typeof mixed)[number] | undefined;
    let most = 1;
    if (known)
      for (const l of mixed) {
        if (!l.parts.has(item.command)) continue;
        const n = [...l.parts].filter((c) => waiting.has(c) && !covered.has(c)).length;
        if (n > most || (n === most && best && l.keys < best.keys)) [best, most] = [l, n];
      }
    if (best) for (const c of best.parts) covered.add(c);
    kept.push(best ? { ...item, levelId: best.id } : item);
  }
  list.splice(0, list.length, ...kept);
}

/** The day's missed commands first, as many as are left of MISSED_A_DAY, then the others by how late they are, then the rest of the missed. */
function shareOut<T extends ReviewItem & { late: number }>(items: readonly T[], missedDone: number): T[] {
  const missed = items.filter((i) => i.reason.kind === 'missed');
  const others = items.filter((i) => i.reason.kind !== 'missed').sort((a, b) => b.late - a.late);
  const now = Math.max(0, MISSED_A_DAY - missedDone);
  return [...missed.slice(0, now), ...others, ...missed.slice(now)];
}

/** Two names of one command: knowing either is knowing both. */
const TWINS: Readonly<Record<string, string>> = { S: 'cc', cc: 'S' };

export type ReviewOutcome = 'good' | 'otherWay' | 'again';

/** How a review went: three stars without a hint and with the command, without the command, or anything else. */
export function reviewOutcome(record: PlayRecord): ReviewOutcome {
  if (record.mode?.kind !== 'review' || record.stars !== 3 || record.hintsUsed > 0) return 'again';
  const { command } = record.mode;
  const used = commandsUsed(record);
  return used.has(command) || used.has(TWINS[command] ?? '') ? 'good' : 'otherWay';
}

/**
 * Update the card after a review practice. Three stars without a hint moves the command up a box
 * (wait longer). The same stars by another way say nothing about the command: the card stays in its
 * box. Anything else starts it over tomorrow. A first review of a command that was not used for
 * a while and is still known skips the shortest waits.
 */
export function applyReview(save: SaveData, record: PlayRecord, now: Date, levelById?: (id: string) => LevelInfo | undefined): SaveData {
  if (record.mode?.kind !== 'review' || !record.completed) return save;
  const { command } = record.mode;
  const next = moveCard(save, command, record, now, reviewOutcome(record));
  const level = levelById?.(record.levelId);
  if (!level || record.stars < 3 || record.hintsUsed > 0) return next;
  // The other commands this play used well, if they were waiting for a review as well.
  const used = commandsUsed(record);
  const weak = weaknesses(save, levelById!);
  const before = lastUses({ ...save, growth: { ...save.growth, uses: {} }, records: save.records.filter((r) => r.startedAt < record.startedAt) });
  const waiting = (c: string) => {
    const card = save.review[c];
    if (!card && level.newCommands.length === 0 && dayNumber(utcDate(now)) - dayNumber(before.get(c) ?? utcDate(now)) >= FADE_DAYS) return true;
    return (!!card && card.due <= utcDate(now)) || (weak.has(c) && (!card || weak.get(c)!.lastAt > card.last));
  };
  // What the text needed without naming it was remembered as much as the command asked for.
  const needed = level.newCommands.length === 0 ? [...partsOf(level)] : introduced(level);
  return needed
    .filter((c) => c !== command && !SKIP.has(c) && used.has(c) && waiting(c))
    .reduce((s, c) => moveCard(s, c, record, now, 'good'), next);
}

function moveCard(save: SaveData, command: string, record: PlayRecord, now: Date, outcome: ReviewOutcome): SaveData {
  const today = utcDate(now);
  const prev = save.review[command];
  const first = () => {
    const last = lastUses({ ...save, growth: { ...save.growth, uses: {} }, records: save.records.filter((r) => r.startedAt < record.startedAt) }).get(command);
    return last && dayNumber(today) - dayNumber(last) >= FADE_DAYS ? REMEMBERED_BOX : 0;
  };
  // Known again on the same day says nothing about the days after: a retry must not send the command away for months.
  if (outcome === 'good' && prev && prev.last.slice(0, 10) === today) return setReviewCard(save, command, { ...prev, last: now.toISOString() });
  const box = outcome === 'good' ? (prev ? Math.min(MAX_BOX, prev.box + 1) : first()) : outcome === 'otherWay' ? (prev?.box ?? 0) : 0;
  // Still known after the longest box: twice as long next time.
  const longer = outcome === 'good' && prev?.box === MAX_BOX ? Math.min(LONGEST_WAIT, 2 * waitOf(prev)) : 0;
  const card: ReviewCard = { box, due: addDays(today, outcome === 'again' ? 1 : Math.max(INTERVALS[box]!, longer)), last: now.toISOString() };
  return setReviewCard(save, command, card);
}
