import { useMemo } from 'react';
import { EDIT_LADDER, LADDER, type EndlessData, type Track } from '../core/endlessData';
import { utcDate } from '../core/daily';
import { loadEndless } from '../core/endlessSync';
import { speedTrend, type SpeedTrend } from '../core/endlessWeeks';
import { browserStore } from '../core/storage';
import { pageStrings } from '../i18n/pages';
import { CodeText } from './CodeText';
import { PageLink, type Go } from './NavBar';

const t = pageStrings.stats;
/** Rounds a move needs before it can be named among the slowest. */
const SLOW_SAMPLES = 6;
/** A change smaller than this, either way, reads as about the same. */
const SAME_PCT = 5;

/** The open moves of a track that are slowest now, each with its seconds per key (stage 125). */
export function slowestNow(d: EndlessData, track: Track, n = 3): { command: string; ms: number }[] {
  const open = track === 'edit' ? EDIT_LADDER.slice(0, d.editOpen) : LADDER.slice(0, d.open);
  const times = open.flatMap((c) => {
    const s = d.skills[c] ?? [];
    return s.length >= SLOW_SAMPLES ? [{ command: c as string, ms: s.reduce((a, x) => a + x.t, 0) / s.length }] : [];
  });
  if (times.length < n + 2) return [];
  return times.sort((a, b) => b.ms - a.ms).slice(0, n);
}

function TrackSpeed({ track, trend, d, go }: { track: Track; trend: SpeedTrend; d: EndlessData; go: Go }) {
  const { points, change } = trend;
  const max = Math.max(...points.map((p) => p.speed));
  const slow = slowestNow(d, track);
  return (
    <div data-testid={`speed-${track}`}>
      <h3 className="panel-title">{t.speedTracks[track]}</h3>
      <p data-testid={`speed-${track}-sentence`}>{change !== null && change >= SAME_PCT ? t.speedFaster(change, points.length) : t.speedSame(points.length)}</p>
      <table className="bar-table">
        <tbody>
          {points.map((p) => {
            const pct = Math.round((p.speed - 1) * 100);
            return (
              <tr key={p.week}>
                <th scope="row" className="dim small">
                  <span className="visually-hidden">{t.speedWeek(p.week)}</span>
                  <span aria-hidden="true">{p.week.slice(5)}</span>
                </th>
                <td className="bar-cell">
                  <span className="bar" style={{ width: `${(p.speed / max) * 100}%` }} aria-hidden="true" />
                </td>
                <td className="small bar-value">
                  {pct > 0 ? `+${pct}%` : `${pct}%`}
                  {!p.compared && <span className="dim"> · {t.speedNotCompared}</span>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {slow.length > 0 && (
        <p className="small" data-testid={`speed-${track}-slow`}>
          <CodeText text={`${t.speedSlow} ${slow.map((s) => t.speedSlowOne(s.command, (s.ms / 1000).toFixed(2))).join(', ')}`} />{' '}
          <PageLink to={{ name: 'endless' }} go={go} current={false} testId={`speed-${track}-practice`} className="btn btn-quiet">
            {t.speedPractice}
          </PageLink>
        </p>
      )}
    </div>
  );
}

/**
 * Speed in endless practice over the weeks (stage 125): on the same moves as the week before, so a new,
 * harder move does not look like getting slower. A track with fewer than two weeks of practice is left out;
 * with neither, one sentence says when there will be something to show.
 */
export function EndlessSpeed({ go }: { go: Go }) {
  const d = useMemo(() => loadEndless(browserStore()).all, []);
  const tracks = (['move', 'edit'] as const).map((track) => ({ track, trend: speedTrend(d, track, utcDate(new Date())) })).filter((x) => x.trend.points.length >= 2);
  if (d.totalRounds === 0) return null;
  return (
    <section className="block" aria-labelledby="speed-h" data-testid="stats-speed">
      <h2 id="speed-h" className="block-title">
        {t.speed}
      </h2>
      {tracks.length === 0 ? (
        <p className="dim" data-testid="speed-need">
          {t.speedNeed}
        </p>
      ) : (
        <>
          {tracks.map((x) => (
            <TrackSpeed key={x.track} track={x.track} trend={x.trend} d={d} go={go} />
          ))}
          <p className="dim small">{t.speedHelp}</p>
        </>
      )}
    </section>
  );
}
