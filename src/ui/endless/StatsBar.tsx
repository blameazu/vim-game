import { DAILY_GOAL, accuracyOf, dayStreak, kpmOf, lastPlayed, paceToday, type EndlessData, type SessionStats, type Track } from '../../core/endless';
import { t, type Mode } from './shared';

export interface StatsBarProps {
  mode: Mode;
  track: Track;
  data: EndlessData;
  today: string;
  session: SessionStats;
  /** The sprint clock: when it started, the time now (both ms) and the seconds left. */
  sprintStart: number | null;
  now: number;
  sprintLeft: number;
}

/** The numbers above the editor: speed, accuracy, streak, and the day or the sprint clock. */
export function StatsBar({ mode, track, data, today, session: s, sprintStart, now, sprintLeft }: StatsBarProps) {
  const streakDays = dayStreak(data, today);
  const todayRounds = data.days[today] ?? 0;
  const pace = paceToday(data, today, track);
  const bestSprint = track === 'edit' ? data.bestEditSprint : data.bestSprint;
  // Before the first round of a visit there is nothing to show yet: 0 keys/min and 100% would only puzzle (stage 90).
  const none = s.rounds === 0 && sprintStart === null;
  // Coming back on another day: the pace they left off at, on the line today's pace takes later (stage 114).
  // Not how long they were away: since stage 98 the game never says that.
  const last = pace.rounds === 0 ? lastPlayed(data, today, track) : null;
  return (
    <section className="endless-stats" aria-label={t.title} data-testid="endless-stats">
      <div className="stat" title={t.kpmHelp}>
        <strong data-testid="endless-kpm">{none ? '–' : mode === 'sprint' && sprintStart !== null ? kpmOf(s, Math.max(1000, now - sprintStart)) : kpmOf(s)}</strong>
        <span>{t.kpm}</span>
      </div>
      <div className="stat">
        <strong data-testid="endless-acc">{none ? '–' : `${Math.round(accuracyOf(s) * 100)}%`}</strong>
        <span>{t.accuracy}</span>
      </div>
      <div className="stat">
        <strong data-testid="endless-streak">{none ? '–' : s.streak}</strong>
        <span>
          {t.streak} · {s.maxStreak > data.bestStreak && data.bestStreak > 0 ? <span className="endless-best" data-testid="endless-streak-record">★ {t.newRecord(s.maxStreak)}</span> : t.best(Math.max(data.bestStreak, s.maxStreak))}
        </span>
      </div>
      {mode === 'sprint' ? (
        <div className="stat stat-clock">
          <strong data-testid="endless-clock">{t.left(sprintLeft)}</strong>
          <span>{sprintStart === null ? t.sprintReady : t.bestSprint(bestSprint)}</span>
        </div>
      ) : (
        <div className="stat">
          <strong data-testid="endless-today">{t.today(Math.min(todayRounds, 9999), DAILY_GOAL)}</strong>
          <span>
            <span className="meter" aria-hidden="true">
              <span style={{ width: `${Math.min(100, (todayRounds / DAILY_GOAL) * 100)}%` }} />
            </span>
            {streakDays > 0 ? t.days(streakDays) : '\u00a0'}
            {pace.rounds > 0 ? (
              <span className="endless-pace" data-testid="endless-pace" title={t.paceHelp}>
                {pace.goal === null ? t.paceNoGoal(pace.kpm) : `${pace.beaten ? '✓ ' : ''}${t.pace(pace.kpm, pace.goal)}`}
              </span>
            ) : last ? (
              <span className="endless-pace" data-testid="endless-last-time">
                {t.lastTime(last.kpm)}
              </span>
            ) : (
              // Its line is kept free, so the editor does not move after the first round.
              <span className="endless-pace">{'\u00a0'}</span>
            )}
          </span>
        </div>
      )}
    </section>
  );
}
