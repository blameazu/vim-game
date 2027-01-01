import { MAX_RUNS } from './duskData';
import { LOG_DAYS, MAX_SESSIONS, STORAGE_KEY, WEEKS, emptyEndless, readEndless, type DayLog, type EndlessData, type WeekMoves } from './endlessData';
import {
  SYNC_KEY,
  addLog,
  addUp,
  hasTry,
  isEmpty,
  isObject,
  newId,
  readEntries,
  readLocal,
  readSync,
  writeSync,
  type Entries,
  type Entry,
  type LocalEndless,
  type Store,
} from './endlessSync';

/** Changing this device's practice and merging it with the account (stage 71). How it works: endlessSync.ts. */

const parkedKey = (username: string) => `vim-path-coach/parked-endless/${username}`;

interface CloudEndless {
  v: 1;
  devices: Entries;
}

/** What was added to the end of a list that keeps only its last entries. */
function appended<T>(before: readonly T[], after: readonly T[]): T[] {
  const old = new Set(before);
  return after.filter((x) => !old.has(x));
}

/** The numbers that grew between two maps, added to a third. */
function grown(own: Record<string, number>, before: Record<string, number>, after: Record<string, number>): Record<string, number> {
  const out = { ...own };
  for (const [k, n] of Object.entries(after)) if (n > (before[k] ?? 0)) out[k] = (own[k] ?? 0) + n - (before[k] ?? 0);
  return out;
}

const grownLog = (own: DayLog | undefined, before: DayLog | undefined, after: DayLog | undefined): DayLog | undefined =>
  !after || after.r === (before?.r ?? 0)
    ? own
    : addLog(own, { r: after.r - (before?.r ?? 0), k: after.k - (before?.k ?? 0), u: after.u - (before?.u ?? 0), ms: after.ms - (before?.ms ?? 0) });

/** This device's rounds of a week with what this play added (stage 125). */
function grownWeek(own: WeekMoves | undefined, before: WeekMoves | undefined, after: WeekMoves | undefined): WeekMoves | undefined {
  if (!after || after === before) return own;
  const out: WeekMoves = { ...own };
  for (const [c, [t, n]] of Object.entries(after)) {
    const [bt, bn] = before?.[c] ?? [0, 0];
    if (n > bn) out[c] = [(own?.[c]?.[0] ?? 0) + t - bt, (own?.[c]?.[1] ?? 0) + n - bn];
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

/**
 * The game played on from everything together (`before` became `after`): this device's part with the same play added.
 * `after` must come from `before` by playing, so lists keep the same entries and only grow at the end.
 */
export function ownAfter(own: EndlessData, before: EndlessData, after: EndlessData): EndlessData {
  if (own === before) return after;
  const skills = { ...own.skills };
  // The tries as the player saw them, the other devices' too: a new try must not bring back old ones from here.
  for (const [c, list] of Object.entries(after.skills)) if (list !== before.skills[c]) skills[c] = list;
  const log = { ...own.log };
  for (const [date, day] of Object.entries(after.log)) {
    if (day === before.log[date]) continue;
    const m = grownLog(own.log[date]?.m, before.log[date]?.m, day.m);
    const e = grownLog(own.log[date]?.e, before.log[date]?.e, day.e);
    log[date] = { ...(m && { m }), ...(e && { e }) };
  }
  const logDays = Object.keys(log).sort().slice(-LOG_DAYS);
  const weeks = { ...own.weeks };
  for (const [week, w] of Object.entries(after.weeks)) {
    if (w === before.weeks[week]) continue;
    const m = grownWeek(own.weeks[week]?.m, before.weeks[week]?.m, w.m);
    const e = grownWeek(own.weeks[week]?.e, before.weeks[week]?.e, w.e);
    weeks[week] = { ...(m && { m }), ...(e && { e }) };
  }
  return {
    v: 1,
    open: Math.max(own.open, after.open),
    editOpen: Math.max(own.editOpen, after.editOpen),
    skills,
    misses: grown(own.misses, before.misses, after.misses),
    asked: grown(own.asked, before.asked, after.asked),
    days: grown(own.days, before.days, after.days),
    totalRounds: own.totalRounds + after.totalRounds - before.totalRounds,
    bestStreak: Math.max(own.bestStreak, after.bestStreak),
    bestSprint: Math.max(own.bestSprint, after.bestSprint),
    bestEditSprint: Math.max(own.bestEditSprint, after.bestEditSprint),
    sessions: [...own.sessions, ...appended(before.sessions, after.sessions)].slice(-MAX_SESSIONS),
    log: Object.fromEntries(logDays.map((d) => [d, log[d]!])),
    // Only what this play touched: another device's date must not make this device's older tries look new.
    last: { ...own.last, ...Object.fromEntries(Object.entries(after.last).filter(([c, d]) => d !== before.last[c] || after.skills[c] !== before.skills[c])) },
    paceDone: after.paceDone,
    bestSet: after.bestSet,
    dailySets: { ...own.dailySets, ...Object.fromEntries(Object.entries(after.dailySets).filter(([date, r]) => r !== before.dailySets[date])) },
    weeks: Object.fromEntries(Object.keys(weeks).sort().slice(-WEEKS).map((w) => [w, weeks[w]!])),
    dusk: { best: Math.max(own.dusk.best, after.dusk.best), runs: own.dusk.runs + after.dusk.runs - before.dusk.runs, last: [...own.dusk.last, ...appended(before.dusk.last, after.dusk.last)].slice(-MAX_RUNS) },
  };
}

/** What is left after a progress reset on another device: the days after it. (Practice has dates, not times.) */
export function sinceReset(d: EndlessData, at: string): EndlessData {
  const day = at.slice(0, 10);
  const later = <T>(x: Record<string, T>) => Object.fromEntries(Object.entries(x).filter(([date]) => date > day));
  const days = later(d.days);
  const runs = d.dusk.last.filter((r) => r.date > day);
  const sessions = d.sessions.filter((s) => s.date > day);
  const best = (list: typeof sessions) => Math.max(0, ...list.map((s) => s.kpm));
  const sprints = sessions.filter((s) => s.mode === 'sprint');
  return {
    ...emptyEndless(),
    skills: Object.fromEntries(Object.entries(d.skills).filter(([c]) => (d.last[c] ?? '') > day)),
    days,
    totalRounds: Object.values(days).reduce((a, b) => a + b, 0),
    bestStreak: Math.max(0, ...sessions.map((s) => s.streak)),
    bestSprint: best(sprints.filter((s) => s.track !== 'edit')),
    bestEditSprint: best(sprints.filter((s) => s.track === 'edit')),
    sessions,
    log: later(d.log),
    last: Object.fromEntries(Object.entries(d.last).filter(([, x]) => x > day)),
    dailySets: later(d.dailySets),
    // A week that began before the reset holds practice from before it too: it goes.
    weeks: later(d.weeks),
    dusk: { best: Math.max(0, ...runs.map((r) => r.steps)), runs: runs.length, last: runs },
  };
}

/** The newest day of practice, or ''. */
const newestDay = (d: EndlessData) => Object.keys(d.days).reduce((a, b) => (a > b ? a : b), '');

/**
 * A browser not used for months stays in the account for good, so its entry keeps only what still shows:
 * all counts and bests, but no tries, sessions or log days that newer ones have pushed out.
 */
function slim(data: unknown, d: EndlessData, all: EndlessData, newest: string): unknown {
  if (!newest || Date.parse(newest) - Date.parse(newestDay(d) || newest) < LOG_DAYS * 86_400_000) return data;
  const shown = <T>(x: Record<string, T>, y: Record<string, unknown>) => Object.fromEntries(Object.entries(x).filter(([k]) => k in y));
  return {
    ...(data as object),
    skills: Object.fromEntries(Object.entries(d.skills).filter(([c, list]) => list.some((s) => hasTry(all.skills[c] ?? [], s)))),
    sessions: d.sessions.filter((s) => all.sessions.length < MAX_SESSIONS || s.date >= all.sessions[0]!.date),
    log: shown(d.log, all.log),
    dailySets: shown(d.dailySets, all.dailySets),
  };
}

/** Equal practice, whatever the order of the fields. */
const same = (a: unknown, b: unknown): boolean => {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => same(x, b[i]));
  if (!isObject(a) || !isObject(b)) return false;
  const keys = Object.keys(a).filter((k) => a[k] !== undefined);
  return keys.length === Object.keys(b).filter((k) => b[k] !== undefined).length && keys.every((k) => same(a[k], b[k]));
};

/** Merge this device with the cloud save. `resetAt`: the account's last progress reset. */
export function mergeEndless(local: LocalEndless, remote: unknown, resetAt?: string): { local: LocalEndless; cloud: CloudEndless } {
  const entries: Entries = { ...local.others };
  for (const [id, e] of Object.entries(readEntries(isObject(remote) ? remote.devices : null))) if (e.rev >= (entries[id]?.rev ?? 0)) entries[id] = e;
  const mine = entries[local.id];
  delete entries[local.id];
  let { own, since } = local;
  // This browser went back to an older copy of itself: the cloud has more of the same rounds.
  const sent = mine && readEndless(mine.data);
  if (sent && sent.totalRounds > own.totalRounds && (mine.since ?? '') >= (since ?? '')) {
    own = sent;
    since = mine.since;
  }
  if (resetAt && (since ?? '') < resetAt) {
    own = sinceReset(own, resetAt);
    since = resetAt;
  }
  const others: Entries = {};
  for (const [id, e] of Object.entries(entries)) {
    const known = !resetAt || (e.since ?? '') >= resetAt;
    const data = known ? e.data : sinceReset(readEndless(e.data), resetAt);
    if (known || !isEmpty(data as EndlessData)) others[id] = known ? e : { rev: e.rev, since: resetAt, data };
  }
  const all = addUp({ ...local, own, others });
  const newest = newestDay(all);
  for (const [id, e] of Object.entries(others)) others[id] = { ...e, data: slim(e.data, readEndless(e.data), all, newest) };
  const upload = slim(own, own, all, newest);
  const unchanged = mine && mine.since === since && same(sent, readEndless(upload));
  const rev = unchanged ? mine.rev : Math.max(local.rev, mine?.rev ?? 0) + 1;
  const devices: Entries = { ...others };
  if (!isEmpty(own)) devices[local.id] = unchanged ? mine : { rev, ...(since ? { since } : {}), data: upload };
  return { local: { own, id: local.id, rev, ...(since ? { since } : {}), others }, cloud: { v: 1, devices } };
}

/** Practice that is new to the account: its last reset was not about it. */
function knowing(l: LocalEndless, resetAt: string): LocalEndless {
  if ((l.since ?? '') >= resetAt) return l;
  return { ...l, since: resetAt, others: Object.fromEntries(Object.entries(l.others).map(([id, e]) => [id, (e.since ?? '') < resetAt ? { ...e, since: resetAt } : e])) };
}

/** One sync: `upload` gives what goes next to the save, `done` keeps the answer here. */
export function endlessSync(store: Store) {
  let last: { cloud: unknown; resetAt: string | undefined } | null = null;
  return {
    /** Unchanged when this browser cannot keep its name: its rounds would count again at every sync. */
    upload(remote: unknown, resetAt: string | undefined, joining = false): unknown {
      last = null;
      try {
        const local = joining && resetAt ? knowing(readLocal(store), resetAt) : readLocal(store);
        writeSync(store, local);
        if (!store || readSync(store.getItem(SYNC_KEY)).id !== local.id) return remote;
        const { cloud } = mergeEndless(local, remote, resetAt);
        last = { cloud, resetAt };
        return Object.keys(cloud.devices).length > 0 || remote ? cloud : undefined;
      } catch {
        return remote;
      }
    },
    /** Once the server has it, and only if the player is still signed in. */
    done(): void {
      if (!last) return;
      try {
        // Read again: the player may have finished a round meanwhile.
        const before = readLocal(store);
        const { local } = mergeEndless(before, last.cloud, last.resetAt);
        if (local.own !== before.own) store?.setItem(STORAGE_KEY, JSON.stringify(local.own));
        writeSync(store, local);
      } catch {
        // The next sync brings it again.
      }
    },
  };
}
export type EndlessSync = ReturnType<typeof endlessSync>;

/** Put a player's practice aside until they sign in here again. False when the browser has no room for it. */
export function parkEndless(store: Store, username: string): boolean {
  try {
    const local = readLocal(store);
    const before = store?.getItem(parkedKey(username));
    const text = JSON.stringify(before ? join(local, readParked(before)) : local);
    store?.setItem(parkedKey(username), text);
    return store?.getItem(parkedKey(username)) === text;
  } catch {
    return false;
  }
}

/** An empty practice for the next player. Only after `parkEndless`. */
export function clearEndless(store: Store): void {
  writeSync(store, { own: emptyEndless(), id: newId(), rev: 0, others: {} });
  store?.setItem(STORAGE_KEY, JSON.stringify(emptyEndless()));
}

function readParked(text: string): LocalEndless {
  const raw: unknown = JSON.parse(text);
  return { ...readSync(text), own: readEndless(isObject(raw) ? raw.own : null) };
}

/** Two sets of practice of one player in one browser: the second one's own rounds become another device's. */
function join(a: LocalEndless, b: LocalEndless): LocalEndless {
  if (isEmpty(a.own) && Object.keys(a.others).length === 0) return b;
  // The same rounds: taken back before, or only half of it because the browser was full.
  const own = a.id === b.id && b.own.totalRounds > a.own.totalRounds ? b.own : a.own;
  const entries: Entries = { ...a.others };
  const add = (id: string, e: Entry) => {
    if (id !== a.id && e.rev > (entries[id]?.rev ?? -1)) entries[id] = e;
  };
  for (const [id, e] of Object.entries(b.others)) add(id, e);
  if (!isEmpty(b.own)) add(b.id, { rev: b.rev + 1, ...(b.since ? { since: b.since } : {}), data: b.own });
  return { ...a, own, others: entries };
}

/** Take back what was put aside for this player; doing it again changes nothing. False when the browser has no room. */
export function unparkEndless(store: Store, username: string): boolean {
  try {
    const text = store?.getItem(parkedKey(username));
    if (!text) return true;
    const local = join(readLocal(store), readParked(text));
    writeSync(store, local);
    store?.setItem(STORAGE_KEY, JSON.stringify(local.own));
    return true;
  } catch {
    // Still aside for the next time.
    return false;
  }
}

export function forgetParkedEndless(store: Store, username: string): void {
  try {
    store?.removeItem?.(parkedKey(username));
  } catch {
    // Taken back again next time, which changes nothing.
  }
}
