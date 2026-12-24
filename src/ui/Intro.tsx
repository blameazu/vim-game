import { useEffect, useMemo, useState } from 'react';
import type { MoveLevel } from '../core/types';
import type { Frame } from '../core/motions';
import { goalProgress } from '../core/goals';
import { ENDLESS_READY, raceFrames, stepByStep } from '../core/newcomer';
import { LEVELS } from '../levels/outline';
import { STAGE1_LEVELS } from '../levels/stage1';
import { strings } from '../i18n';
import { Replay } from './Replay';
import { CodeText } from './CodeText';
import { usePrefersReducedMotion } from './usePrefersReducedMotion';

const t = strings.intro;
const KEY_MS = 110;
/** The one level that home needs whole, so it does not come from the outline. */
const RACE = STAGE1_LEVELS.find((l) => l.id === ENDLESS_READY) as MoveLevel;

/**
 * First visit only, in the side column: the same trip walked letter by letter and with w and b.
 * It runs once (a moving picture that never stops would need a pause button) and can be run again.
 */
export function Intro({ onEndless, onChapters, onSignIn }: { onEndless: () => void; onChapters: () => void; onSignIn?: () => void }) {
  const level = RACE;
  const [slow, fast] = useMemo<[Run, Run]>(
    () => {
      const { slow, fast } = raceFrames(level);
      const run = (keys: Run['keys'], frames: Frame[]): Run => ({ keys, frames, progress: goalProgress(level, frames) });
      return [run(stepByStep(level), slow), run(level.recommended.keys, fast)];
    },
    [level],
  );
  const total = slow.keys.length;
  const reduced = usePrefersReducedMotion();
  const [step, setStep] = useState(reduced ? total : 0);
  useEffect(() => {
    if (step >= total) return;
    // The first look at the text needs a moment before anything moves.
    const id = window.setTimeout(() => setStep((s) => s + 1), step === 0 ? 900 : KEY_MS);
    return () => window.clearTimeout(id);
  }, [step, total]);

  return (
    <section className="side-panel intro-race" aria-labelledby="race-h" data-testid="intro">
      <h2 id="race-h" className="side-title">
        {t.raceTitle}
      </h2>
      <p className="dim small">
        <CodeText text={t.race(slow.keys.length, fast.keys.length, LEVELS.findIndex((l) => l.id === level.id) + 1)} />
      </p>
      {/* The sentence above says the same in words. */}
      <div aria-hidden="true">
        <Replay level={level} {...slow} label={t.slow} step={step} testId="race-slow" />
        <Replay level={level} {...fast} label={t.fast} step={step} testId="race-fast" />
      </div>
      {!reduced && (
        <button type="button" className="btn btn-quiet small" onClick={() => setStep(0)} disabled={step < total} data-testid="race-again">
          {t.again}
        </button>
      )}
      <p className="small intro-known">
        <span className="dim">
          <CodeText text={t.known} />
        </span>{' '}
        <button type="button" className="btn btn-quiet small" onClick={onChapters} data-testid="intro-chapters">
          {t.pickChapter}
        </button>{' '}
        <button type="button" className="btn btn-quiet small" onClick={onEndless} data-testid="intro-endless">
          ∞ {strings.endless.entry}
        </button>
      </p>
      {/* Someone with an account on another device sees the first visit here: show the way to their progress. */}
      {onSignIn && (
        <p className="small intro-known">
          <span className="dim">{t.haveAccount}</span>{' '}
          <button type="button" className="btn btn-quiet small" onClick={onSignIn} data-testid="intro-sign-in">
            {t.signIn}
          </button>
        </p>
      )}
    </section>
  );
}

interface Run {
  keys: MoveLevel['recommended']['keys'];
  frames: Frame[];
  progress: number[];
}
