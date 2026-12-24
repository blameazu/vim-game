import type { PlayRecord } from './types';
import { addRecord, emptySave, keepRecords, type BestResult, type Growth, type PersonalBest, type ReviewCard, type SaveData, type Start } from './storage';
import { MASTERY_STEPS } from './growth';

/**
 * Merge two saves of the same player (this device and the cloud). Progress
 * only goes up, so the merge keeps the better of everything: it is the same
 * whichever save comes first, and merging again changes nothing.
 * A reset is the exception: what was played before the last one stays gone, on every device.
 */
export function mergeSaves(x: SaveData, y: SaveData): SaveData {
  const reset = (x.reset?.at ?? '') > (y.reset?.at ?? '') ? x.reset : y.reset;
  const [a, b] = [sinceReset(x, reset?.at), sinceReset(y, reset?.at)];
  const start = laterStart(a.start, b.start);
  return {
    version: a.version,
    records: mergeRecords(a.records, b.records),
    best: mergeMap(a.best, b.best, betterBest),
    personalBest: mergeMap(a.personalBest, b.personalBest, betterPersonal),
    review: mergeMap(a.review, b.review, betterCard),
    growth: mergeGrowth(a.growth, b.growth),
    ...(reset ? { reset } : {}),
    ...(start ? { start } : {}),
  };
}

/** The save without its reset, unless that reset was made in this account. */
export function withoutReset(s: SaveData, except?: string): SaveData {
  if (!s.reset || s.reset.by === except) return s;
  const { reset: _reset, ...rest } = s;
  return rest;
}

/** The save as one that already knows this reset: nothing in it is from before, whatever the times say. */
export function knowingReset(s: SaveData, reset: SaveData['reset']): SaveData {
  return reset && (s.reset?.at ?? '') < reset.at ? { ...s, reset } : s;
}

/**
 * A save that does not know about the reset yet (another device or tab): only its plays from after the
 * reset count. The rest is built from those again (growth when the merged save is applied).
 */
function sinceReset(s: SaveData, resetAt: string | undefined): SaveData {
  if (!resetAt || s.reset?.at === resetAt) return s;
  const fresh = s.records.filter((r) => r.startedAt >= resetAt).reduce(addRecord, emptySave());
  return { ...fresh, ...(s.start && s.start.at >= resetAt ? { start: s.start } : {}), review: Object.fromEntries(Object.entries(s.review).filter(([, c]) => c.last >= resetAt)) };
}

/** The latest choice of where to start. */
function laterStart(x: Start | undefined, y: Start | undefined): Start | undefined {
  if (!x || !y) return x ?? y;
  if (x.at !== y.at) return x.at > y.at ? x : y;
  return x.chapter >= y.chapter ? x : y;
}

const recordKey = (r: PlayRecord) => `${r.startedAt}|${r.levelId}`;

function mergeRecords(a: readonly PlayRecord[], b: readonly PlayRecord[]): PlayRecord[] {
  const byKey = new Map<string, PlayRecord>();
  for (const r of [...a, ...b]) {
    const prev = byKey.get(recordKey(r));
    // The same play saved twice: keep the one that got further.
    if (!prev || (r.completed && !prev.completed) || (r.completed === prev.completed && r.keys.length > prev.keys.length)) byKey.set(recordKey(r), r);
  }
  return keepRecords([...byKey.entries()].sort(([x], [y]) => (x < y ? -1 : x > y ? 1 : 0)).map(([, r]) => r));
}

function mergeMap<T>(a: Record<string, T>, b: Record<string, T>, better: (x: T, y: T) => T): Record<string, T> {
  const out: Record<string, T> = { ...a };
  for (const [k, v] of Object.entries(b)) out[k] = k in out ? better(out[k]!, v) : v;
  return out;
}

/** A newer level version wins; then more stars; then fewer keys. */
function betterBest(x: BestResult, y: BestResult): BestResult {
  if (x.levelVersion !== y.levelVersion) return x.levelVersion > y.levelVersion ? x : y;
  if (x.stars !== y.stars) return x.stars > y.stars ? x : y;
  if (x.keys !== y.keys) return x.keys < y.keys ? x : y;
  return x;
}

function betterPersonal(x: PersonalBest, y: PersonalBest): PersonalBest {
  if (x.levelVersion !== y.levelVersion) return x.levelVersion > y.levelVersion ? x : y;
  if (x.keys.length !== y.keys.length) return x.keys.length < y.keys.length ? x : y;
  return x.keys.join('') <= y.keys.join('') ? x : y;
}

/** The card practiced last is the current one. */
function betterCard(x: ReviewCard, y: ReviewCard): ReviewCard {
  if (x.last !== y.last) return x.last > y.last ? x : y;
  if (x.box !== y.box) return x.box > y.box ? x : y;
  return x.due <= y.due ? x : y;
}

const union = (a: readonly string[], b: readonly string[]) => [...new Set([...a, ...b])];
const sortedUnion = (a: readonly string[], b: readonly string[]) => union(a, b).sort();

function mergeGrowth(a: Growth, b: Growth): Growth {
  const uses: Record<string, string[]> = {};
  for (const c of new Set([...Object.keys(a.uses), ...Object.keys(b.uses)])) {
    // More than the top mastery step is never needed (as in syncGrowth).
    uses[c] = sortedUnion(a.uses[c] ?? [], b.uses[c] ?? []).slice(0, MASTERY_STEPS[MASTERY_STEPS.length - 1]);
  }
  const kata: Record<string, number> = { ...a.kata };
  for (const [d, n] of Object.entries(b.kata)) kata[d] = Math.max(kata[d] ?? 0, n);
  // Achievements keep the order they were earned in on this device; new ones from the cloud follow.
  const achieved = union(a.achieved, b.achieved);
  // Two devices may each have chosen this week's quests: pick one the same way on both.
  const week = !a.week ? b.week : !b.week ? a.week : a.week.id !== b.week.id ? (a.week.id > b.week.id ? a.week : b.week) : JSON.stringify(a.week) <= JSON.stringify(b.week) ? a.week : b.week;
  return {
    dailies: sortedUnion(a.dailies, b.dailies),
    reviews: sortedUnion(a.reviews, b.reviews),
    uses,
    achieved,
    quests: sortedUnion(a.quests, b.quests),
    ...(week ? { week } : {}),
    kata,
  };
}
