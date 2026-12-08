import { useMemo } from 'react';
import type { DailyTier, Level, PlayMode } from '../core/types';
import type { SaveData } from '../core/storage';
import { dailyCounts, dailyPuzzle, dailyResult, replayDates } from '../core/daily';
import { reviewQueue } from '../core/review';
import { bestStars, firstUnfinished, isUnlocked } from '../core/progress';
import { DAILY_ADVANCED, DAILY_BEGINNER, LEVELS, TASKS, levelById } from '../levels';
import { loc, strings } from '../i18n';
import { Stars } from './Stars';
import { CodeText } from './CodeText';
import { WeekQuests } from './WeekQuests';
import { golfResult } from '../core/golf';
import { GOLF_AFTER, golfForDate } from '../levels/golf';

const t = strings.home;
const POOLS: Record<DailyTier, readonly Level[]> = { beginner: DAILY_BEGINNER, advanced: DAILY_ADVANCED };

/** Extras open once their `unlockAfter` level is finished. */
export function extraOpen(level: Level, save: SaveData): boolean {
  return !level.unlockAfter || !!save.best[level.unlockAfter];
}

function chapterName(levelId: string | undefined): string {
  const l = levelId ? levelById(levelId) : undefined;
  return l ? (strings.chapters[l.chapter] ?? '') : '';
}

/** Main levels the player may open (for review practice). */
export function openLevels(save: SaveData): Level[] {
  return LEVELS.filter((_, i) => isUnlocked(LEVELS, i, save));
}

export interface HomeProps {
  save: SaveData;
  today: string;
  /** Current time (ms), for the countdown to the next daily puzzles. */
  now: number;
  onPlay: (id: string, mode?: PlayMode) => void;
}

/** "5 h 12 min" until the next UTC midnight. */
export function untilNextDay(now: number): { h: number; m: number } {
  const left = Math.max(0, 86_400_000 - (now % 86_400_000));
  const mins = Math.ceil(left / 60_000);
  return { h: Math.floor(mins / 60), m: mins % 60 };
}

/** Across the top of the home screen: where to go next, and how far the player is. */
export function ContinueBar({ save, onPlay }: Pick<HomeProps, 'save' | 'onPlay'>) {
  const allDone = LEVELS.every((l) => save.best[l.id]);
  const next = LEVELS[firstUnfinished(LEVELS, save)]!;
  const started = LEVELS.some((l) => save.best[l.id]);
  const done = LEVELS.filter((l) => save.best[l.id]).length;
  const stars = LEVELS.reduce((n, l) => n + bestStars(l, save), 0);
  return (
    <div className="home-lead">
      {allDone ? (
        <p className="all-done">{t.allDone}</p>
      ) : (
        <div className="continue">
          <button type="button" className="btn btn-primary btn-big" onClick={() => onPlay(next.id)} data-testid="continue" autoFocus>
            {started ? t.continue : t.start} <span className="dim">{LEVELS.indexOf(next) + 1}.</span> {loc(next.title)}
          </button>
        </div>
      )}
      <p className="lead-stats" data-testid="lead-stats">
        <span>
          <strong>{done}</strong>
          {t.leadLevels(LEVELS.length)}
        </span>
        <span>
          <strong>{stars}</strong>
          {t.leadStars(LEVELS.length * 3)}
        </span>
      </p>
    </div>
  );
}

/** The daily shortest: one puzzle, the proven shortest shown up front. */
function GolfRow({ save, today, onPlay }: Pick<HomeProps, 'save' | 'today' | 'onPlay'>) {
  const open = !!save.best[GOLF_AFTER];
  const level = golfForDate(today);
  const { best, tries } = golfResult(save, today);
  const shortest = level.best.keys.length;
  return (
    <li>
      <button
        type="button"
        className="row-btn"
        disabled={!open}
        onClick={() => onPlay(level.id, { kind: 'golf', date: today })}
        data-testid="golf"
        data-level={level.id}
      >
        <span>{t.golf}</span>
        <span className="row-sub">
          {!open ? t.dailyLocked(chapterName(GOLF_AFTER)) : best ? t.golfDone(best.totalKeys, shortest, tries) : t.golfOpen(shortest)}
        </span>
      </button>
    </li>
  );
}

/** Today, in the side column: the daily puzzles, review and this week's quests. */
export function Home({ save, today, now, onPlay }: HomeProps) {
  const queue = useMemo(() => reviewQueue(save, openLevels(save), levelById, today), [save, today]);
  const wait = untilNextDay(now);
  const counts = dailyCounts(save, today);
  return (
    <>
      <section className="side-panel" aria-labelledby="today-h" data-testid="today">
        <h2 id="today-h" className="side-title">
          {t.today}
          <span className="side-note" data-testid="next-daily" title={t.todayHelp}>
            {t.nextIn(wait.h, wait.m)}
          </span>
        </h2>
        <ul className="rows">
          {(['beginner', 'advanced'] as const).map((tier) => {
            const level = dailyPuzzle(POOLS[tier], tier, today);
            const open = extraOpen(level, save);
            const done = dailyResult(save, today, tier);
            return (
              <li key={tier}>
                <button
                  type="button"
                  className="row-btn"
                  disabled={!open}
                  onClick={() => onPlay(level.id, { kind: 'daily', date: today, tier })}
                  data-testid={`daily-${tier}`}
                  data-level={level.id}
                >
                  <span>
                    {t.tier[tier]}: {loc(level.title)}
                  </span>
                  <span className="row-sub">
                    {!open ? t.dailyLocked(chapterName(level.unlockAfter)) : done ? t.dailyDone(done.stars, done.totalKeys) : t.dailyOpen}
                  </span>
                </button>
              </li>
            );
          })}
          <GolfRow save={save} today={today} onPlay={onPlay} />
        </ul>
        {counts.week > 0 && (
          <p className="small dim" data-testid="daily-counts">
            {t.dailyCounts(counts.week, counts.run)}
          </p>
        )}
        <details className="earlier" data-testid="earlier">
          <summary>{t.earlier}</summary>
          <p className="dim small">{t.earlierHelp}</p>
          <table className="earlier-table">
            <tbody>
              {replayDates(today).map((date) => (
                <tr key={date}>
                  <th scope="row" className="dim small">
                    {date}
                  </th>
                  {(['beginner', 'advanced'] as const).map((tier) => {
                    const level = dailyPuzzle(POOLS[tier], tier, date);
                    const open = extraOpen(level, save);
                    const done = dailyResult(save, date, tier);
                    return (
                      <td key={tier}>
                        <button
                          type="button"
                          className="btn btn-quiet earlier-btn"
                          disabled={!open}
                          onClick={() => onPlay(level.id, { kind: 'daily', date, tier })}
                          data-testid={`earlier-${date}-${tier}`}
                          data-level={level.id}
                          title={open ? undefined : t.dailyLocked(chapterName(level.unlockAfter))}
                        >
                          {t.tier[tier]}: {loc(level.title)}
                          <span className="level-keys">{!open ? t.lockedShort : done ? `✓ ${t.dailyPastDone(done.stars, done.totalKeys)}` : t.dailyPastOpen}</span>
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </details>

        {queue.length > 0 && (
          <div className="side-part" data-testid="review">
          <h3 className="side-sub">{t.review}</h3>
          <ul className="rows review-list">
            {queue.map((item) => {
              const level = levelById(item.levelId)!;
              const why =
                item.reason.kind === 'missed'
                  ? t.reviewMissed(item.command, item.reason.misses, loc(levelById(item.reason.levelId)?.title ?? { en: '' }))
                  : t.reviewDue(item.reason.daysSince);
              return (
                <li key={item.command}>
                  <button
                    type="button"
                    className="row-btn"
                    onClick={() => onPlay(level.id, { kind: 'review', command: item.command })}
                    data-testid={`review-${item.command}`}
                  >
                    <span>
                      <CodeText text={t.reviewItem(item.command)} />
                    </span>
                    <span className="row-sub review-why" data-testid="review-why">
                      <CodeText text={why} /> {t.reviewIn(loc(level.title))}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          </div>
        )}
        <WeekQuests save={save} onPlay={onPlay} />
      </section>
    </>
  );
}

/** Real tasks, shown after the chapters. */
export function Tasks({ save, onPlay }: Pick<HomeProps, 'save' | 'onPlay'>) {
  return (
    <details className="chapter" data-testid="tasks">
      <summary className="chapter-head">
        <h2 id="tasks-h" className="chapter-title">
          {t.tasks}
        </h2>
        <span className="chapter-meta">{t.tasksMeta(TASKS.filter((l) => save.best[l.id]).length, TASKS.length)}</span>
      </summary>
      <ol className="rows level-list">
        {TASKS.map((level) => {
          const open = extraOpen(level, save);
          const stars = bestStars(level, save);
          return (
            <li key={level.id}>
              <button
                type="button"
                className="row-btn level-row task-row"
                disabled={!open}
                onClick={() => onPlay(level.id, { kind: 'task' })}
                data-testid={`level-${level.id}`}
                title={open ? undefined : t.taskLocked(chapterName(level.unlockAfter))}
              >
                <span className="level-num" aria-hidden="true">
                  ·
                </span>
                <span className="level-title">{loc(level.title)}</span>
                {open ? <Stars count={stars} label={strings.select.starsLabel(stars)} /> : <span className="level-locked">{t.taskLocked(chapterName(level.unlockAfter))}</span>}
                {open && <span className="level-best" />}
              </button>
            </li>
          );
        })}
      </ol>
    </details>
  );
}
