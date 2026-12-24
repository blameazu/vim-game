/**
 * Hands endless practice's likely next searches to a worker (stage 78), and takes back what it found.
 * Without workers (or if one fails), nothing happens: the page does the searches itself, as before.
 */
import { hasReach, primeReach, reachKey, type Reached } from '../core/endlessReach';
import type { PrefetchAnswer, PrefetchJob } from '../core/endlessWorker';
import type { EditRound } from '../core/endlessEdit';

let worker: Worker | null | undefined;
// A two-place edit round the helper made for the next round (stage 116), until it is taken.
let spare: EditRound | null = null;

function helper(): Worker | null {
  if (worker !== undefined) return worker;
  try {
    worker = new Worker(new URL('../core/endlessWorker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<PrefetchAnswer>) => {
      if (Array.isArray(e.data)) for (const [key, r] of e.data) primeReach(key, r as Reached[]);
      else if (e.data.two) spare = e.data.two;
    };
    worker.onerror = () => {
      worker?.terminate();
      worker = null;
    };
  } catch {
    worker = null;
  }
  return worker;
}

/** The jobs not done yet go to the helper, replacing the ones it had. */
export function prefetch(jobs: readonly PrefetchJob[]) {
  const todo = jobs.filter((j) => j.kind !== 'reach' || !hasReach(reachKey(j.job)));
  if (todo.length === 0) return;
  helper()?.postMessage(todo);
}

// The round last taken, and for which round it was: React may make the same next round twice.
let taken: { after: number; round: EditRound } | null = null;

/** The two-place round the helper made, once for the round after round `after` (stage 116); null when none is ready. */
export function takeTwoPlace(after: number): EditRound | null {
  if (taken?.after === after) return taken.round;
  const r = spare;
  spare = null;
  taken = r ? { after, round: r } : null;
  return r;
}

/** Asks the helper for a two-place round for the next round, unless one is waiting. Without a helper, none come. */
export function prepareTwoPlace(job: Extract<PrefetchJob, { kind: 'two' }>) {
  if (spare) return;
  helper()?.postMessage([job]);
}
