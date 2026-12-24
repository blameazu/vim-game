/**
 * Hands endless practice's likely next searches to a worker (stage 78), and takes back what it found.
 * Without workers (or if one fails), nothing happens: the page does the searches itself, as before.
 */
import { hasReach, primeReach, reachKey, type Reached } from '../core/endlessReach';
import type { PrefetchJob } from '../core/endlessWorker';

let worker: Worker | null | undefined;

function helper(): Worker | null {
  if (worker !== undefined) return worker;
  try {
    worker = new Worker(new URL('../core/endlessWorker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<[string, Reached[]][]>) => {
      for (const [key, r] of e.data) primeReach(key, r);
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
