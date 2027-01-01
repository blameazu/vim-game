import { joinDusk } from './duskData';
import type { KeyValueStore } from './storage';
import {
  DAILY_SETS,
  EDIT_START,
  LOG_DAYS,
  MAX_SESSIONS,
  SAMPLES,
  START,
  STORAGE_KEY,
  WEEKS,
  emptyEndless,
  parseEndless,
  readEndless,
  type DayLog,
  type EndlessData,
  type Sample,
  type WeekMoves,
} from './endlessData';

/**
 * Endless practice in the account (stage 71).
 *
 * Every device keeps its own rounds apart from what the others did, and only that device changes them. The cloud
 * save has one entry per device, and a merge takes the newest copy of each entry. What the player sees is all
 * entries added up. So nothing is counted twice however often or in whatever order devices sync, and nothing is
 * lost when two of them practice offline.
 *
 * This device's rounds stay under the old key in the old format: earlier versions of the game read them as before.
 *
 * Here is what the home screen needs; the merge itself is in endlessMerge.ts, loaded by signed-in players and the practice.
 */

export type Store = (KeyValueStore & { removeItem?(key: string): void }) | null;

/** This device's name in the cloud save, and the rounds of the other devices. */
export const SYNC_KEY = 'vim-path-coach/endless-sync';

/** One device's practice. Only that device raises `rev`. */
export interface Entry {
  rev: number;
  /** The last progress reset this entry knows of: practice from before it is gone. */
  since?: string;
  /** Kept as received, so a field from a newer version of the game survives an older one. */
  data: unknown;
}
export type Entries = Record<string, Entry>;

export interface LocalEndless {
  own: EndlessData;
  id: string;
  rev: number;
  since?: string;
  others: Entries;
}

export const isObject = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
export const newId = () => crypto.getRandomValues(new Uint32Array(2)).reduce((s, n) => s + n.toString(36), '');

export function readEntries(x: unknown): Entries {
  if (!isObject(x)) return {};
  return Object.fromEntries(
    Object.entries(x).flatMap(([id, e]) => (isObject(e) && typeof e.rev === 'number' && isObject(e.data) ? [[id, { rev: e.rev, ...(typeof e.since === 'string' ? { since: e.since } : {}), data: e.data }]] : [])),
  );
}

/** The other devices' part, and this device's name; a browser that never synced gets a new name. */
export function readSync(text: string | null): Omit<LocalEndless, 'own'> {
  try {
    const v: unknown = JSON.parse(text ?? 'null');
    if (isObject(v) && typeof v.id === 'string') return { id: v.id, rev: typeof v.rev === 'number' ? v.rev : 0, ...(typeof v.since === 'string' ? { since: v.since } : {}), others: readEntries(v.others) };
  } catch {
    // Unreadable: start a new name.
  }
  return { id: newId(), rev: 0, others: {} };
}

export const readLocal = (store: Store): LocalEndless => ({ ...readSync(store?.getItem(SYNC_KEY) ?? null), own: parseEndless(store?.getItem(STORAGE_KEY) ?? null) });

export function writeSync(store: Store, { own: _own, ...rest }: LocalEndless): void {
  const text = JSON.stringify(rest);
  if (store?.getItem(SYNC_KEY) !== text) store?.setItem(SYNC_KEY, text);
}

/** This device's practice and everything together. Never throws. */
export function loadEndless(store: Store): { own: EndlessData; all: EndlessData } {
  try {
    const l = readLocal(store);
    return { own: l.own, all: addUp(l) };
  } catch {
    return { own: emptyEndless(), all: emptyEndless() };
  }
}

export const addUp = (l: LocalEndless) =>
  combine([
    ...Object.keys(l.others)
      .sort()
      .map((id) => readEndless(l.others[id]!.data)),
    l.own,
  ]);

const sum = <T extends Record<string, number>>(list: readonly T[]) => {
  const out: Record<string, number> = {};
  for (const x of list) for (const [k, n] of Object.entries(x)) out[k] = (out[k] ?? 0) + n;
  return out;
};
export const addLog = (a: DayLog | undefined, b: DayLog | undefined): DayLog | undefined => (a && b ? { r: a.r + b.r, k: a.k + b.k, u: a.u + b.u, ms: a.ms + b.ms } : (a ?? b));
/** Two devices' rounds of the same week and track, added up (stage 125). */
export function addWeek(a: WeekMoves | undefined, b: WeekMoves | undefined): WeekMoves | undefined {
  if (!a || !b) return a ?? b;
  const out: WeekMoves = { ...a };
  for (const [c, [t, n]] of Object.entries(b)) out[c] = [(out[c]?.[0] ?? 0) + t, (out[c]?.[1] ?? 0) + n];
  return out;
}

/** Each week's rounds of several devices, added up, the newest WEEKS weeks. */
export function addWeeks(list: readonly EndlessData['weeks'][]): EndlessData['weeks'] {
  const out: EndlessData['weeks'] = {};
  for (const week of [...new Set(list.flatMap((w) => Object.keys(w)))].sort().slice(-WEEKS)) {
    let m: WeekMoves | undefined;
    let e: WeekMoves | undefined;
    for (const w of list) {
      m = addWeek(m, w[week]?.m);
      e = addWeek(e, w[week]?.e);
    }
    out[week] = { ...(m && { m }), ...(e && { e }) };
  }
  return out;
}

const latest = (list: readonly Record<string, string>[]) => {
  const out: Record<string, string> = {};
  for (const x of list) for (const [k, d] of Object.entries(x)) if (d > (out[k] ?? '')) out[k] = d;
  return out;
};
export const top = (a?: number, b?: number) => Math.max(a ?? 0, b ?? 0);

/**
 * The newest tries of one move. The device that practiced it last comes last, and it may hold copies of
 * tries from the others (`ownAfter`): those are left out here.
 */
function newestTries(c: string, devices: readonly EndlessData[]): Sample[] {
  const byDate = devices.filter((d) => d.skills[c]).sort((x, y) => ((x.last[c] ?? '') < (y.last[c] ?? '') ? -1 : (x.last[c] ?? '') > (y.last[c] ?? '') ? 1 : 0));
  let out: Sample[] = [];
  for (const d of byDate.reverse()) out = [...d.skills[c]!.filter((s) => !hasTry(out, s)), ...out];
  return out.slice(-SAMPLES);
}
export const hasTry = (list: readonly Sample[], s: Sample) => list.some((x) => x.e === s.e && x.t === s.t);

/**
 * Several devices as one: rounds are added, bests are the best of any, the newest tries of each move count.
 * The last one is this device: among tries and sessions of the same day, its own are the newest.
 */
export function combine(devices: readonly EndlessData[]): EndlessData {
  const list = devices.filter((d) => !isEmpty(d));
  if (list.length === 0) return devices.at(-1) ?? emptyEndless();
  if (list.length === 1) return list[0]!;
  const skills: EndlessData['skills'] = {};
  for (const c of new Set(list.flatMap((d) => Object.keys(d.skills)))) skills[c] = newestTries(c, list);
  const log: EndlessData['log'] = {};
  for (const date of [...new Set(list.flatMap((d) => Object.keys(d.log)))].sort().slice(-LOG_DAYS)) {
    let m: DayLog | undefined;
    let e: DayLog | undefined;
    for (const d of list) {
      m = addLog(m, d.log[date]?.m);
      e = addLog(e, d.log[date]?.e);
    }
    log[date] = { ...(m && { m }), ...(e && { e }) };
  }
  const dailySets: EndlessData['dailySets'] = {};
  for (const d of list) for (const [date, r] of Object.entries(d.dailySets)) if (r.kpm > (dailySets[date]?.kpm ?? 0)) dailySets[date] = r;
  const m = Math.max(...list.map((d) => top(d.bestSet.m)));
  const e = Math.max(...list.map((d) => top(d.bestSet.e)));
  const most = (f: (d: EndlessData) => number) => Math.max(...list.map(f));
  return {
    v: 1,
    open: most((d) => d.open),
    editOpen: most((d) => d.editOpen),
    skills,
    misses: sum(list.map((d) => d.misses)),
    asked: sum(list.map((d) => d.asked)),
    days: sum(list.map((d) => d.days)),
    totalRounds: list.reduce((n, d) => n + d.totalRounds, 0),
    bestStreak: most((d) => d.bestStreak),
    bestSprint: most((d) => d.bestSprint),
    bestEditSprint: most((d) => d.bestEditSprint),
    sessions: list
      .flatMap((d) => d.sessions)
      .sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : 0))
      .slice(-MAX_SESSIONS),
    log,
    last: latest(list.map((d) => d.last)),
    paceDone: latest(list.map((d) => d.paceDone as Record<string, string>)),
    bestSet: { ...(m > 0 && { m }), ...(e > 0 && { e }) },
    dailySets: Object.fromEntries(Object.entries(dailySets).sort(([x], [y]) => (x < y ? -1 : 1)).slice(-DAILY_SETS)),
    weeks: addWeeks(list.map((d) => d.weeks)),
    dusk: joinDusk(list.map((d) => d.dusk)),
  };
}

export const isEmpty = (d: EndlessData) => d.totalRounds === 0 && d.sessions.length === 0 && d.open <= START && d.editOpen <= EDIT_START && Object.keys(d.skills).length === 0;

/** Progress reset here. A new name: signed out, the reset is not the account's, and its own entry must stay as it is. */
export function resetEndless(store: Store, at: string): void {
  writeSync(store, { own: emptyEndless(), id: newId(), rev: 0, since: at, others: {} });
  store?.setItem(STORAGE_KEY, JSON.stringify(emptyEndless()));
}
