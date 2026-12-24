/**
 * Endless practice's helper (stage 78): while the player is on a round, it does the searches the next
 * round will likely need and sends them to the page, so the next round appears at once. The page picks
 * rounds from them exactly as from its own searches, so the rounds (and the daily set) are the same.
 */
import { reach, recordReach, type ReachJob, type Reached } from './endlessReach';
import { dailyRound } from './endlessDaily';
import { makeTwoPlaceRound, type EditRound, type EditSkill } from './endlessEdit';
import { KATA_TEXTS } from '../levels/kata';
import { MORE_TEXTS } from '../levels/endlessTexts';

// The game's texts, as edit rounds use them (src/ui/endless/nextRound.ts).
const TEXTS = [...KATA_TEXTS, ...MORE_TEXTS];

/** A two-place edit round (stage 116) made ahead: it takes two searches, too long to make when a round ends. */
export interface TwoPlaceJob {
  kind: 'two';
  focus: EditSkill;
  edits: readonly EditSkill[];
  motions: readonly string[];
}
export type PrefetchJob = { kind: 'reach'; job: ReachJob } | { kind: 'daily'; date: string; upto: number } | TwoPlaceJob;
/** What the helper sends back: searches, or a two-place round (null when none could be made). */
export type PrefetchAnswer = [string, readonly Reached[]][] | { two: EditRound | null; focus: EditSkill };

let queue: PrefetchJob[] = [];
let running = false;
let done: [string, readonly Reached[]][] = [];
recordReach((key, r) => done.push([key, r]));

const post = (m: unknown) => (self as unknown as { postMessage: (m: unknown) => void }).postMessage(m);

function step() {
  const job = queue.shift();
  if (!job) {
    running = false;
    return;
  }
  if (job.kind === 'reach') reach(job.job);
  else if (job.kind === 'two') post({ two: makeTwoPlaceRound(TEXTS, job.focus, job.edits, job.motions, Math.random), focus: job.focus });
  else for (let i = 0; i < job.upto; i++) dailyRound(job.date, i);
  if (done.length) {
    post(done);
    done = [];
  }
  // One job at a time, so a newer list from the page comes first.
  setTimeout(step, 0);
}

self.onmessage = (e: MessageEvent<PrefetchJob[]>) => {
  // A new round makes the old guesses stale: the newest list replaces them.
  queue = [...e.data];
  if (!running) {
    running = true;
    setTimeout(step, 0);
  }
};
