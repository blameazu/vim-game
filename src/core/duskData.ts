/** What the runs before dark keep (stage 154), with the rest of endless practice. Apart from the rules: home shows the best one. */

/** Targets on one road, from camp to camp. */
export const ROAD_STEPS = 5;
/** Runs kept in the list. */
export const MAX_RUNS = 20;

export interface DuskRun {
  /** UTC date. */
  date: string;
  steps: number;
}
export interface DuskData {
  best: number;
  /** All runs ever with at least one step. */
  runs: number;
  /** Most recent last, at most MAX_RUNS. */
  last: DuskRun[];
}

export const emptyDusk = (): DuskData => ({ best: 0, runs: 0, last: [] });

/** A finished run added. One without a step is not a run. */
export function addRun(d: DuskData, run: DuskRun): DuskData {
  if (run.steps < 1) return d;
  return { best: Math.max(d.best, run.steps), runs: d.runs + 1, last: [...d.last, run].slice(-MAX_RUNS) };
}

const count = (x: unknown) => (typeof x === 'number' && Number.isInteger(x) && x > 0 ? x : 0);

/** Missing before stage 154: no runs. */
export function readDusk(x: unknown): DuskData {
  const raw = (x && typeof x === 'object' ? x : {}) as Partial<DuskData>;
  const last = Array.isArray(raw.last) ? raw.last.filter((r) => r && typeof r.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.date) && count(r.steps) > 0).slice(-MAX_RUNS) : [];
  return { best: count(raw.best), runs: count(raw.runs), last };
}

/** Several devices together: the best of any, all runs, the newest of the list. */
export const joinDusk = (list: readonly DuskData[]): DuskData => ({
  best: Math.max(0, ...list.map((d) => d.best)),
  runs: list.reduce((a, d) => a + d.runs, 0),
  last: list
    .flatMap((d) => d.last)
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
    .slice(-MAX_RUNS),
});
