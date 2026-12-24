import type { RefObject } from 'react';
import { t, type SprintResult } from './shared';

/** A finished 60 s sprint. */
export function SprintEnd({ end, onAgain, againRef }: { end: SprintResult; onAgain: () => void; againRef: RefObject<HTMLButtonElement | null> }) {
  return (
    <section className="panel endless-sprint-end" data-testid="endless-sprint-end">
      <h2 className="panel-title">{t.sprintDone}</h2>
      <p className="endless-score">{t.sprintScore(end.kpm)}</p>
      <p>{t.sprintLine(end.rounds, end.acc, end.streak)}</p>
      {end.best && <p className="endless-best">★ {t.newBest}</p>}
      <div className="actions">
        <button type="button" className="btn btn-primary" onClick={onAgain} data-testid="endless-again" ref={againRef}>
          {t.again}
        </button>
      </div>
    </section>
  );
}
