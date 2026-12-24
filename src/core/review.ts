import type { Level, PlayRecord } from './types';
import { setReviewCard, type ReviewCard, type SaveData } from './storage';
import { missedCommands, splitCommands } from './commands';
import { COMEBACK_DAYS } from './comeback';
import { addDays, dayNumber, utcDate } from './daily';

/** Days to wait after a good practice, per Leitner box. */
export const INTERVALS = [1, 3, 7, 14, 30] as const;
export const MAX_BOX = INTERVALS.length - 1;
/** Reviews a day: a list that can be finished, not one that fills up again. */
export const REVIEWS_A_DAY = 3;

/** Longest recommended path of a level that takes over a review from the teaching level. */
const MIXED_KEYS = 14;

/** Commands never worth a review card: too basic, or typing rather than a technique. */
const SKIP = new Set(['h', 'j', 'k', 'l', 'i', ':', ':wq']);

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
 * recommended path uses that the player never pressed.
 */
export function weaknesses(save: SaveData, levelById: (id: string) => Level | undefined, since?: string): Map<string, Weakness> {
  const out = new Map<string, Weakness>();
  for (const r of save.records) {
    if (!r.completed || (since && r.startedAt <= since)) continue;
    const level = levelById(r.levelId);
    if (!level || level.version !== r.levelVersion) continue;
    if (r.totalKeys <= level.recommended.keys.length) continue;
    for (const c of missedCommands(
      r.keys.map((k) => k.key),
      level.recommended.keys,
      3,
    )) {
      if (SKIP.has(c)) continue;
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

export type ReviewReason =
  | { kind: 'missed'; misses: number; levelId: string }
  | { kind: 'due'; daysSince: number; box: number }
  /** Back after a break: learned, and not used since then. */
  | { kind: 'rusty'; daysSince: number };

export interface ReviewItem {
  command: string;
  /** A short level whose recommended path uses the command. */
  levelId: string;
  reason: ReviewReason;
}

/** The level introduces the command. */
export const teaches = (l: Level, command: string) =>
  l.newCommands.some((c) => c.keys.split(' ').includes(command) || (command === 'count' && c.keys === '1-9'));

/**
 * Levels whose recommended path uses a command. Levels that teach it come first,
 * then levels that teach nothing new, then levels that teach another command
 * (practicing `b` on the Visual-mode level would mostly be about `v`); shortest
 * first within each.
 */
export function practiceLevels(levels: readonly Level[], command: string): Level[] {
  const focus = (l: Level) => (teaches(l, command) ? 0 : l.newCommands.length === 0 ? 1 : 2);
  return levels
    .filter((l) => splitCommands(l.recommended.keys).some((c) => c.parts.includes(command)))
    .sort((a, b) => focus(a) - focus(b) || a.recommended.keys.length - b.recommended.keys.length);
}

/** Reviews done today, whatever they earned. Cards moved by the same play share its time and count once. */
export const reviewedToday = (save: SaveData, today: string): number =>
  new Set(Object.values(save.review).map((c) => c.last).filter((last) => last.slice(0, 10) === today)).size;

/** The last day each command was used in a finished play. */
function lastUses(save: SaveData): Map<string, string> {
  const out = new Map<string, string>();
  for (const r of save.records) {
    if (!r.completed) continue;
    const date = r.startedAt.slice(0, 10);
    for (const c of splitCommands(r.keys.map((k) => k.key))) for (const p of c.parts) if (date > (out.get(p) ?? '')) out.set(p, date);
  }
  return out;
}

/** For a player back after a break: how long it was, and the level they will go on with. */
export interface Comeback {
  daysAway: number;
  next?: Level;
}

/**
 * What to practice today, most urgent first, at most `max` items (by default what is left of today's reviews).
 * 1. Commands missed again after their last practice (or never practiced).
 * 2. Practiced commands whose card is due.
 * 3. After a break: learned commands not used since then, the latest learned first.
 * After a break, what the next level needs comes before everything else.
 * `levels` are the levels the player may open; practice uses the shortest one.
 */
export function reviewQueue(
  save: SaveData,
  levels: readonly Level[],
  levelById: (id: string) => Level | undefined,
  today: string,
  back?: Comeback | null,
  max = REVIEWS_A_DAY - reviewedToday(save, today),
  /** When each command last went well in endless practice (stage 75): that is practice too. */
  elsewhere: Readonly<Record<string, string>> = {},
): ReviewItem[] {
  if (max <= 0) return [];
  const items: (ReviewItem & { rank: number })[] = [];
  const pick = (command: string, avoid?: string) => {
    const options = practiceLevels(levels, command);
    const first = options[0];
    // Another level than last time, unless the first one teaches the command and the other does not.
    const other = options.find((l) => l.id !== avoid);
    return (first && other && teaches(first, command) && !teaches(other, command) ? first : (other ?? first))?.id;
  };
  // After two good reviews the player knows the teaching level by heart: use the command somewhere else.
  const pickMixed = (command: string) => practiceLevels(levels, command).find((l) => l.newCommands.length === 0 && l.recommended.keys.length <= MIXED_KEYS)?.id ?? pick(command);
  const weak = weaknesses(save, levelById);
  for (const w of weak.values()) {
    const card = save.review[w.command];
    if (card && w.lastAt <= card.last) continue; // nothing new since the last practice
    const levelId = pick(w.command, w.lastLevelId);
    if (!levelId) continue;
    items.push({ command: w.command, levelId, reason: { kind: 'missed', misses: w.misses, levelId: w.lastLevelId }, rank: 1000 + w.misses });
  }
  for (const [command, card] of Object.entries(save.review)) {
    if (card.due > today || items.some((i) => i.command === command)) continue;
    const other = elsewhere[command];
    if (other && other > card.last.slice(0, 10) && dayNumber(today) - dayNumber(other) < INTERVALS[card.box]!) continue;
    const levelId = card.box >= 2 ? pickMixed(command) : pick(command);
    if (!levelId) continue;
    const daysSince = Math.max(0, dayNumber(today) - dayNumber(card.last.slice(0, 10)));
    items.push({ command, levelId, reason: { kind: 'due', daysSince, box: card.box }, rank: 500 + daysSince });
  }
  if (back && back.daysAway >= COMEBACK_DAYS) {
    const used = lastUses(save);
    const finished = levels.filter((l) => save.best[l.id]);
    const learned = [...new Set(finished.flatMap((l) => l.newCommands.flatMap((c) => c.keys.split(' '))).map((c) => (c === '1-9' ? 'count' : c)))];
    learned.forEach((command, i) => {
      if (SKIP.has(command) || save.review[command] || items.some((it) => it.command === command)) return;
      const last = [used.get(command) ?? '', elsewhere[command] ?? ''].sort().pop();
      const daysSince = last ? dayNumber(today) - dayNumber(last) : back.daysAway;
      const levelId = practiceLevels(finished, command)[0]?.id;
      if (daysSince >= COMEBACK_DAYS && levelId) items.push({ command, levelId, reason: { kind: 'rusty', daysSince }, rank: i });
    });
    const needed = new Set(back.next ? splitCommands(back.next.recommended.keys).flatMap((c) => c.parts) : []);
    for (const it of items) if (needed.has(it.command)) it.rank += 2000;
  }
  items.sort((a, b) => b.rank - a.rank || a.command.localeCompare(b.command));
  // One play of a level practices everything in it: f and F on the same level are one review, not two.
  const levelIds = new Set<string>();
  const once = items.filter((it) => !levelIds.has(it.levelId) && !!levelIds.add(it.levelId));
  return once.slice(0, max).map(({ rank: _rank, ...i }) => i);
}

/**
 * Update the card after a review practice. Three stars without a hint moves
 * the command up a box (wait longer); anything else starts it over tomorrow.
 */
export function applyReview(save: SaveData, record: PlayRecord, now: Date, levelById?: (id: string) => Level | undefined): SaveData {
  if (record.mode?.kind !== 'review' || !record.completed) return save;
  const { command } = record.mode;
  const next = moveCard(save, command, record, now);
  const level = levelById?.(record.levelId);
  if (!level || record.stars < 3 || record.hintsUsed > 0) return next;
  // The other commands this play used well, if they were waiting for a review as well.
  const used = new Set(splitCommands(record.keys.map((k) => k.key)).flatMap((c) => c.parts));
  const weak = weaknesses(save, levelById!);
  const waiting = (c: string) => {
    const card = save.review[c];
    return (!!card && card.due <= utcDate(now)) || (weak.has(c) && (!card || weak.get(c)!.lastAt > card.last));
  };
  return level.newCommands
    .flatMap((c) => c.keys.split(' '))
    .map((c) => (c === '1-9' ? 'count' : c))
    .filter((c) => c !== command && !SKIP.has(c) && used.has(c) && waiting(c))
    .reduce((s, c) => moveCard(s, c, record, now), next);
}

function moveCard(save: SaveData, command: string, record: PlayRecord, now: Date): SaveData {
  const today = utcDate(now);
  const prev = save.review[command];
  const good = record.stars === 3 && record.hintsUsed === 0;
  const box = good ? (prev ? Math.min(MAX_BOX, prev.box + 1) : 0) : 0;
  const card: ReviewCard = { box, due: addDays(today, good ? INTERVALS[box]! : 1), last: now.toISOString() };
  return setReviewCard(save, command, card);
}
