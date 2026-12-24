import { recentDays, weekTrend, type EndlessData, type Track } from '../../core/endless';
import { t } from './shared';

/**
 * Progress in one place (stage 56): keys per minute day by day (the last two weeks of this track),
 * this week against the last, the bests, and recent sessions folded away.
 */
export function Progress({ data, today, track, streak }: { data: EndlessData; today: string; track: Track; streak: number }) {
  const days = recentDays(data, today, track, 14);
  const trend = weekTrend(data, today, track);
  const edit = track === 'edit';
  const bests = [
    (data.bestSet[edit ? 'e' : 'm'] ?? 0) > 0 && t.bestSetShort(data.bestSet[edit ? 'e' : 'm']!),
    (edit ? data.bestEditSprint : data.bestSprint) > 0 && t.bestSprintShort(edit ? data.bestEditSprint : data.bestSprint),
    Math.max(data.bestStreak, streak) > 0 && t.bestStreakShort(Math.max(data.bestStreak, streak)),
  ].filter((x): x is string => !!x);
  const sessions = data.sessions.filter((x) => (x.track ?? 'move') === track).slice(-5).reverse();
  if (!days.some((d) => d.log) && sessions.length === 0) return null;
  const max = Math.max(1, ...days.map((d) => d.kpm));
  const w = 14 * 22;
  const h = 64;
  return (
    <section className="panel" aria-labelledby="days-h" data-testid="endless-days">
      <h2 id="days-h" className="panel-title">
        {t.daysHeading}
      </h2>
      {days.some((d) => d.log) && <svg className="endless-days" viewBox={`-14 0 ${w + 28} ${h + 14}`} width={w + 28} height={h + 14} role="img" aria-label={days.filter((d) => d.log).map((d) => t.dayBar(d.date, d.kpm, d.log!.r)).join('; ')}>
        {days.map((d, i) => {
          const bh = d.log ? Math.max(2, (d.kpm / max) * (h - 4)) : 0;
          return (
            <g key={d.date}>
              {d.log ? <rect x={i * 22 + 3} y={h - bh} width={16} height={bh} fill={d.date === today ? 'var(--goal)' : 'var(--accent)'} /> : <rect x={i * 22 + 3} y={h - 1} width={16} height={1} fill="var(--text-dim)" />}
              {(i % 7 === 0 || d.date === today) && (
                <text x={i * 22 + 11} y={h + 12} textAnchor="middle" fontSize="9" fill="var(--text-dim)">
                  {d.date.slice(5)}
                </text>
              )}
            </g>
          );
        })}
      </svg>}
      <p className="small" data-testid="endless-trend">
        {trend.now === null ? t.trendNeed : trend.before === null ? t.trendWeek(trend.now) : t.trend(trend.now, trend.before)}
      </p>
      {bests.length > 0 && (
        <p className="small dim" data-testid="endless-bests">
          {t.bests} {bests.join(' · ')}
        </p>
      )}
      {sessions.length > 0 && (
        <details className="earlier" data-testid="endless-history">
          <summary>{t.historyHeading}</summary>
          <ol className="endless-history">
            {sessions.map((x, i) => (
              <li key={i}>
                <span className="dim">{x.date}</span> {t.modes[x.mode]} · {t.sprintScore(x.kpm)} · {Math.round(x.accuracy * 100)}% · {t.rounds(x.rounds)}
              </li>
            ))}
          </ol>
        </details>
      )}
    </section>
  );
}
