import { useEffect, useMemo, useState } from 'react';
import type { Level, PlayRecord } from '../core/types';
import { coach } from '../core/coach';
import { solveLevel } from '../core/solver';
import { keysForStars } from '../core/scoring';
import { loc, strings } from '../i18n';
import { Replay } from './Replay';
import { Stars } from './Stars';
import { CodeText } from './CodeText';
import { usePrefersReducedMotion } from './usePrefersReducedMotion';

const t = strings.result;
const STEP_MS = 450;

export interface ResultScreenProps {
  level: Level;
  record: PlayRecord;
  hasNext: boolean;
  onRetry: () => void;
  onNext: () => void;
  onLevels: () => void;
}

export function ResultScreen({ level, record, hasNext, onRetry, onNext, onLevels }: ResultScreenProps) {
  const playerKeys = useMemo(() => record.keys.map((k) => k.key), [record]);
  const recommended = level.recommended.keys;
  const shortest = useMemo(() => solveLevel(level), [level]);
  const report = useMemo(
    () => coach(level, playerKeys, recommended, shortest?.length),
    [level, playerKeys, recommended, shortest],
  );
  const reduced = usePrefersReducedMotion();
  const maxStep = Math.max(playerKeys.length, recommended.length);
  const [step, setStep] = useState(reduced ? maxStep : 0);
  const [playing, setPlaying] = useState(!reduced);

  useEffect(() => {
    if (!playing) return;
    if (step >= maxStep) {
      setPlaying(false);
      return;
    }
    const id = window.setTimeout(() => setStep((s) => s + 1), STEP_MS);
    return () => window.clearTimeout(id);
  }, [playing, step, maxStep]);

  const togglePlay = () => {
    if (playing) setPlaying(false);
    else {
      if (step >= maxStep) setStep(0);
      setPlaying(true);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      const target = e.target as HTMLElement | null;
      const onButton = target?.tagName === 'BUTTON';
      if (e.key === 'Enter' && !onButton) {
        e.preventDefault();
        if (hasNext) onNext();
        else onLevels();
      } else if (e.key === 'r' || e.key === 'R' || e.key === 'F2') {
        e.preventDefault();
        onRetry();
      } else if (e.key === 'l' || e.key === 'L') {
        e.preventDefault();
        onLevels();
      } else if (e.key === ' ' && !onButton) {
        e.preventDefault();
        togglePlay();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const tip = report.tip;
  const why = tip.kind === 'improve' ? strings.coach.why[tip.why] : loc(level.recommended.reason);
  const rec = recommended.length;
  const nextStar =
    record.stars < 3
      ? t.nextStar(record.stars + 1, keysForStars((record.stars + 1) as 2 | 3, rec))
      : null;

  return (
    <main className="result" data-testid="result">
      <h1 className="result-title">
        {t.heading}: <span className="dim">{loc(level.title)}</span>
      </h1>

      <div className="score-row">
        <Stars count={record.stars} label={t.starsLabel(record.stars)} large />
        <dl className="score-table">
          <div>
            <dt>{t.you}</dt>
            <dd data-testid="result-keys">{t.keys(record.totalKeys)}</dd>
          </div>
          <div>
            <dt>{t.recommended}</dt>
            <dd>{t.keys(rec)}</dd>
          </div>
          {shortest && (
            <div>
              <dt>{t.shortest}</dt>
              <dd>{t.keys(shortest.length)}</dd>
            </div>
          )}
        </dl>
      </div>
      {nextStar && <p className="dim">{nextStar}</p>}

      <section className="panel coach" aria-labelledby="coach-h">
        <h2 id="coach-h" className="panel-title">
          {t.coach}
        </h2>
        <p data-testid="coach-tip">
          <CodeText text={strings.coach.tip(tip)} />
        </p>
        <p className="coach-why" data-testid="coach-why">
          <CodeText text={why} />
        </p>
      </section>

      <div className="replays">
        <Replay level={level} keys={playerKeys} label={t.you} step={step} highlight={report.playerRange} testId="replay-player" />
        <Replay
          level={level}
          keys={recommended}
          label={t.recommended}
          step={step}
          highlight={report.betterRange}
          testId="replay-recommended"
        />
      </div>
      {report.playerRange && <p className="dim small">{t.replayHint}</p>}

      <div className="actions">
        <button type="button" className="btn" onClick={togglePlay}>
          {playing ? t.pause : t.replay}
        </button>
        <button type="button" className="btn" onClick={onRetry} data-testid="retry">
          {t.retry}
        </button>
        {hasNext ? (
          <button type="button" className="btn btn-primary" onClick={onNext} data-testid="next">
            {t.next}
          </button>
        ) : (
          <span className="all-done">{t.allDone}</span>
        )}
        <button type="button" className="btn btn-quiet" onClick={onLevels}>
          {t.levels}
        </button>
      </div>
    </main>
  );
}
