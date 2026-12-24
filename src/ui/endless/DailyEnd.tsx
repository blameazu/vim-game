import type { RefObject } from 'react';
import { clock, dailyShareText } from '../../core/endlessDaily';
import { ShareBox } from '../ShareBox';
import { siteUrl } from '../useRouter';
import { t, type DailyEnd } from './shared';

/** The daily set's result: speed, time, each round as ■ or □, against the friend and the player's best, and text to share. */
export function DailyEndPanel({ end, onAgain, onBack, againRef }: { end: DailyEnd; onAgain: () => void; onBack: () => void; againRef: RefObject<HTMLButtonElement | null> }) {
  const { result, marks } = end;
  const share = dailyShareText({ date: end.date, result, marks, url: siteUrl() });
  return (
    <>
      <section className="panel endless-sprint-end" data-testid="endless-daily-end">
        <h2 className="panel-title">{t.dailyDone(end.date)}</h2>
        <p className="endless-score">{t.sprintScore(result.kpm)}</p>
        <p>{t.dailyLine(clock(result.ms), result.perfect, marks.length)}</p>
        {end.vs ? <p className={result.kpm > end.vs ? 'endless-best' : undefined} data-testid="endless-daily-vs">{result.kpm > end.vs ? t.dailyWin(end.vs) : t.dailyLose(end.vs, end.vs - result.kpm + 1)}</p> : null}
        {end.before && (end.better ? <p className="endless-best">{t.dailyBetter(end.before.kpm)}</p> : <p className="dim">{t.dailyBest(end.before.kpm)}</p>)}
        <p className="endless-marks" aria-label={t.dailyMarks(result.perfect, marks.length)} data-testid="endless-daily-marks">
          {marks.map((m, i) => `${i > 0 && i % 5 === 0 ? ' ' : ''}${m ? '■' : '□'}`).join('')}
        </p>
        <p className="dim small" aria-hidden="true">
          {t.dailyMarks(result.perfect, marks.length)}
        </p>
        <div className="actions">
          <button type="button" className="btn btn-primary" onClick={onAgain} data-testid="endless-again" ref={againRef}>
            {t.dailyAgain}
          </button>
          <button type="button" className="btn" onClick={onBack} data-testid="endless-daily-back">
            {t.dailyBack}
          </button>
        </div>
      </section>
      <ShareBox text={share} note={t.shareNote} />
    </>
  );
}
