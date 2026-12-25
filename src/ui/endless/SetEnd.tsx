import type { ReactNode, RefObject } from 'react';
import type { SetSummary } from '../../core/endless';
import { PRACTICE_ROUNDS, type PaceKind, type SetAdvice } from '../../core/endlessPace';
import { CodeText } from '../CodeText';
import { label, secs, t } from './shared';

export type SetResult = SetSummary & { advice: SetAdvice };

export interface SetEndProps {
  end: SetResult;
  onAgain: () => void;
  onStop: () => void;
  onPractice: (kind: PaceKind, before: number) => void;
  againRef: RefObject<HTMLButtonElement | null>;
  /** A move that opened during the set (stage 144): its notice says it, so no other line names it again. */
  opened?: string | null;
  /** What the set's last round brought (a beaten pace goal, a new move): told here, not in more boxes under it (stage 90). */
  children?: ReactNode;
}

/** A finished set: speed, accuracy, what got better, and one thing to work on. */
export function SetEnd({ end: given, onAgain, onStop, onPractice, againRef, opened, children }: SetEndProps) {
  // A move that just opened rose from 0%, and gets more rounds anyway: "most improved" and "work on" would repeat the notice.
  const end = opened
    ? { ...given, improved: given.improved?.command === opened ? null : given.improved, advice: given.advice?.kind === 'weakest' && given.advice.command === opened ? null : given.advice }
    : given;
  return (
    <section className="panel endless-sprint-end" data-testid="endless-set-end">
      <h2 className="panel-title">{t.setDone(end.rounds)}</h2>
      <p className="endless-score">{t.sprintScore(end.kpm)}</p>
      <p>{t.setLine(end.accuracy, end.perfect, end.rounds)}</p>
      {end.record ? <p className="endless-best">★ {end.best > 0 ? t.setRecord(end.best) : t.setFirst}</p> : <p className="dim">{t.setBest(end.best)}</p>}
      {/* Below the best, against the usual pace too (stage 114): such a set can still be a good one. */}
      {!end.record && end.usual !== null && end.usual > 0 && (
        <p className="dim" data-testid="endless-set-usual">
          {t.setUsual(end.kpm, end.usual)}
        </p>
      )}
      {end.improved && (
        <p data-testid="endless-set-improved">
          ↑ <CodeText text={t.setImproved(label(end.improved.command), Math.round(end.improved.from * 100), Math.round(end.improved.to * 100))} />
        </p>
      )}
      {end.faster && (
        <p data-testid="endless-set-faster">
          ↑ <CodeText text={t.setFaster(label(end.faster.command), secs(end.faster.from), secs(end.faster.to))} />
        </p>
      )}
      {end.advice?.kind === 'weakest' ? (
        <p className="dim">
          <CodeText text={t.setNext(label(end.advice.command))} />
        </p>
      ) : end.advice ? (
        <p data-testid="endless-set-tip" data-kind={end.advice.kind}>
          ⏱ {t.paceTip[end.advice.kind](end.advice.ms)}{' '}
          <button type="button" className="btn btn-quiet small" onClick={() => end.advice && end.advice.kind !== 'weakest' && onPractice(end.advice.kind, end.advice.ms)} data-testid="endless-practice">
            {t.practiceStart(PRACTICE_ROUNDS)}
          </button>
        </p>
      ) : null}
      {children}
      <div className="actions">
        <button type="button" className="btn btn-primary" onClick={onAgain} data-testid="endless-again" ref={againRef}>
          {t.setAgain}
        </button>
        <button type="button" className="btn" onClick={onStop} data-testid="endless-stop">
          {t.setStop}
        </button>
      </div>
    </section>
  );
}
