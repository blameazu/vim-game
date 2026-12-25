import { pathDone } from '../core/optional';
import type { DailyTier, LevelInfo, PlayMode } from '../core/types';
import type { SaveData } from '../core/storage';
import { dailyCounts, dailyPuzzle, dailyResult, replayDates } from '../core/daily';
import { REVIEWS_A_DAY, reviewMode, reviewedToday, type ReviewItem } from '../core/review';
import { lastLearned } from '../core/comeback';
import { XP } from '../core/growth';
import { bestStars, cheatSheet, firstUnfinished, isPast, isUnlocked } from '../core/progress';
import { DAILY_ADVANCED, DAILY_BEGINNER, LEVELS, TASKS, levelById } from '../levels/outline';
import { loc, strings } from '../i18n';
import { Stars } from './Stars';
import { CodeText } from './CodeText';
import { commandText } from './commandText';
import { CheatSheet } from './CheatSheet';
import { WeekQuests } from './WeekQuests';
import { golfResult } from '../core/golf';
import { DAILY_SET_AFTER, isNewcomer } from '../core/newcomer';
import { commandCount, currentPart, learnedLastTime, partProgress } from '../core/way';
import { GOLF_AFTER, golfForDate } from '../levels/golf';

const t = strings.home;
const r = strings.review;
const POOLS: Record<DailyTier, readonly LevelInfo[]> = { beginner: DAILY_BEGINNER, advanced: DAILY_ADVANCED };

/** Extras open once their `unlockAfter` level is finished or skipped. */
export function extraOpen(level: LevelInfo, save: SaveData): boolean {
  return !level.unlockAfter || isPast(LEVELS, level.unlockAfter, save);
}

/** The real tasks the player can open but has not finished, in order. */
export const tasksToDo = (save: SaveData): LevelInfo[] => TASKS.filter((l) => extraOpen(l, save) && !save.best[l.id]);

/** One thing to do today: a review, a daily puzzle or the daily shortest. */
export interface TodayStep {
  /** The row it stands for on the home screen. */
  row: string;
  /** What the button that leads there says. */
  label: string;
  levelId: string;
  mode: PlayMode;
}

/**
 * The one suggestion for today: practice what you miss first, then today's daily puzzles, then the daily
 * shortest. The home screen marks it, and the result of a daily puzzle leads on to it.
 */
export function nextOfToday(save: SaveData, today: string, queue: readonly ReviewItem[]): TodayStep | null {
  const review = queue[0];
  if (review) return { row: `review-${review.command}`, label: review.blind ? r.nextMemory : r.next(review.command), levelId: review.levelId, mode: reviewMode(review) };
  for (const tier of ['beginner', 'advanced'] as const) {
    const level = dailyPuzzle(POOLS[tier], tier, today);
    if (extraOpen(level, save) && !dailyResult(save, today, tier))
      return { row: `daily-${tier}`, label: t.nextOfToday(t.dailyName(tier)), levelId: level.id, mode: { kind: 'daily', date: today, tier } };
  }
  if (isPast(LEVELS, GOLF_AFTER, save) && golfResult(save, today).tries === 0)
    return { row: 'golf', label: t.nextOfToday(t.golf), levelId: golfForDate(today).id, mode: { kind: 'golf', date: today } };
  return null;
}

function chapterName(levelId: string | undefined): string {
  const l = levelId ? levelById(levelId) : undefined;
  return l ? (strings.chapters[l.chapter] ?? '') : '';
}

/** Something locked in the side column: the level that opens it, and its name. */
export interface Locked {
  after: string;
  name: string;
}

/**
 * One line instead of a row per locked item: what the next chapter to finish opens.
 * Locked rows are not shown, so a new player sees only what they can play.
 */
export function NextUnlock({ locked, testid }: { locked: readonly Locked[]; testid: string }) {
  if (locked.length === 0) return null;
  const order = (l: Locked) => LEVELS.findIndex((x) => x.id === l.after);
  const first = locked.reduce((a, b) => (order(b) < order(a) ? b : a));
  const names = locked.filter((l) => chapterName(l.after) === chapterName(first.after)).map((l) => l.name);
  return (
    <p className="small dim" data-testid={testid}>
      {t.opensAfter(chapterName(first.after), names)}
    </p>
  );
}

/** Main levels the player may open (for review practice). */
export function openLevels(save: SaveData): LevelInfo[] {
  return LEVELS.filter((_, i) => isUnlocked(LEVELS, i, save));
}

export interface HomeProps {
  save: SaveData;
  today: string;
  /** Current time (ms), for the countdown to the next daily puzzles. */
  now: number;
  /** Today's reviews still to do. */
  queue: readonly ReviewItem[];
  /** One more review, offered quietly once today's are done. */
  more?: ReviewItem | null;
  onPlay: (id: string, mode?: PlayMode) => void;
  /** Today's endless set, the same for everyone (stage 54): the best speed so far, or null. */
  dailySet?: { kpm: number | null; onPlay: () => void };
  /** Back after a break: the big button starts the reviews, so they are not listed a second time. */
  comeback?: boolean;
}

/** "5 h 12 min" until the next UTC midnight. */
export function untilNextDay(now: number): { h: number; m: number } {
  const left = Math.max(0, 86_400_000 - (now % 86_400_000));
  const mins = Math.ceil(left / 60_000);
  return { h: Math.floor(mins / 60), m: mins % 60 };
}

export interface ContinueBarProps extends Pick<HomeProps, 'save' | 'today' | 'onPlay'> {
  monk?: React.ReactNode;
  onRealVim: () => void;
  /** Back after a break: say what came last, and offer a warm-up first. */
  comeback: boolean;
  /** A touch screen without a keyboard: carrying the page to a computer is the next step, not playing. */
  noKeys?: boolean;
  keyboardNote?: React.ReactNode;
  /** The first of today's reviews, and how many there are. */
  warmUp?: ReviewItem;
  warmUps?: number;
}

/** Across the top of the home screen: where to go next, and how far the player is. */
export function ContinueBar({ save, today, onPlay, monk, onRealVim, comeback, noKeys = false, keyboardNote, warmUp, warmUps = 0 }: ContinueBarProps) {
  const allDone = pathDone(LEVELS, save);
  // With the path done: the real tasks, then today's reviews, then a real editor (stage 121). Stars are left to who wants them.
  const task = allDone ? tasksToDo(save)[0] : undefined;
  const review = allDone && !task && !comeback ? warmUp : undefined;
  const next = allDone ? undefined : LEVELS[firstUnfinished(LEVELS, save)]!;
  const starless = allDone && !task ? LEVELS.find((l) => bestStars(l, save) < 3) : undefined;
  const started = LEVELS.some((l) => save.best[l.id]);
  const done = LEVELS.filter((l) => save.best[l.id]).length;
  const stars = LEVELS.reduce((n, l) => n + bestStars(l, save), 0);
  const isNew = isNewcomer(save);
  const warm = comeback ? warmUp : undefined;
  // The chapter the next level is in: how close its end is.
  const chapter = next ? LEVELS.filter((l) => l.chapter === next.chapter) : [];
  const left = chapter.filter((l) => !save.best[l.id]).length;
  const parts = partProgress(LEVELS, save);
  const part = currentPart(LEVELS, save);
  const count = commandCount(LEVELS, save);
  const lastTime = isNew || comeback || allDone ? [] : learnedLastTime(LEVELS, save, today);
  const label = !started ? t.start : t.continue;
  const wayOn = (
    <button type="button" className={warm || noKeys ? 'btn' : 'btn btn-primary btn-big'} onClick={() => (task ? onPlay(task.id, { kind: 'task' }) : next ? onPlay(next.id) : review ? onPlay(review.levelId, reviewMode(review)) : onRealVim())} data-testid="continue" autoFocus={!warm && !noKeys}>
      {task ? <>{t.realTask} {loc(task.title)}</> : next ? <>{label} <span className="dim">{LEVELS.indexOf(next) + 1}.</span> {loc(next.title)}</> : review ? r.todays(warmUps) : strings.realVim.link}
    </button>
  );
  return (
    <div className={isNew ? 'home-lead home-lead-new' : 'home-lead'}>
      {monk && <div className="lead-monk">{monk}</div>}
      {isNew && (
        <div className="lead-intro">
          <h1 className="lead-title">{strings.intro.title}</h1>
          <p className="dim">{strings.intro.lead}</p>
        </div>
      )}
      {keyboardNote}
      <div className="continue">
        {allDone && !comeback && (
          <div data-testid="path-done">
            <p className="all-done">{LEVELS.every((l) => save.best[l.id]) ? t.allDone : t.pathDone}</p>
            <p>{t.whatNow}</p>
          </div>
        )}
        {comeback && (
          <p className="welcome-back" data-testid="welcome-back">
            <CodeText text={r.welcome(lastLearned(LEVELS, save))} />
          </p>
        )}
        {warm && (
          <button type="button" className={noKeys ? 'btn' : 'btn btn-primary btn-big'} onClick={() => onPlay(warm.levelId, reviewMode(warm))} data-testid="warm-up" autoFocus={!noKeys}>
            {r.warmUp(warmUps)}
          </button>
        )}{' '}
        {wayOn}{' '}
        {allDone && (task || review) && (
          <button type="button" className="btn" onClick={onRealVim} data-testid="to-real-vim">
            {strings.realVim.link}
          </button>
        )}{' '}
        {starless && !comeback && (
          <button type="button" className="btn btn-quiet" onClick={() => onPlay(starless.id)} data-testid="more-stars">
            {t.moreStars} {LEVELS.indexOf(starless) + 1}. {loc(starless.title)}
          </button>
        )}
        {!isNew && !comeback && chapter.length > 0 && (
          <p className="lead-chapter" data-testid="lead-chapter">
            <span className="lead-pips" aria-hidden="true">
              {chapter.map((l) => (
                <span key={l.id} className={save.best[l.id] ? 'pip pip-done' : l === next ? 'pip pip-next' : 'pip'} />
              ))}
            </span>
            {t.leadChapter(next!.chapter, strings.chapters[next!.chapter] ?? '', left)}
          </p>
        )}
        {lastTime.length > 0 && (
          <p className="dim small lead-last" data-testid="last-time">
            <CodeText text={t.lastTime(lastTime)} />
          </p>
        )}
        {comeback && <CheatSheet entries={cheatSheet(LEVELS, save)} />}
      </div>
      {/* Zero of everything says nothing to someone who just arrived. */}
      {!isNew && (
        <div className="lead-way">
          {part !== null && (
            <p className="lead-part" data-testid="lead-part">
              <strong>{t.leadPart(part + 1, strings.parts[part]!)}</strong> <span className="dim small">{t.leadPartWay(parts[part]!.done, parts[part]!.total)}</span>
            </p>
          )}
          {/* One stretch per part, as long as its levels. */}
          <span className="lead-track" aria-hidden="true">
            {parts.map((p) => (
              <span key={p.part} className={p.part === part ? 'here' : undefined} style={{ flexGrow: p.total }}>
                <span style={{ width: `${(p.done / p.total) * 100}%` }} />
              </span>
            ))}
          </span>
          <p className="lead-stats" data-testid="lead-stats">
            <span className="lead-commands">{t.leadCommands(count.learned, count.practiced)}</span>
            <span>{t.leadTotal(done, LEVELS.length, stars)}</span>
          </p>
        </div>
      )}
    </div>
  );
}

/** The one row suggested first today: a word, not only a color. */
function Suggested() {
  return (
    <span className="suggested-tag" data-testid="suggested">
      {t.suggested}
    </span>
  );
}

/** The daily shortest: one puzzle, the proven shortest shown up front. */
function GolfRow({ save, today, onPlay, suggested }: Pick<HomeProps, 'save' | 'today' | 'onPlay'> & { suggested: boolean }) {
  const open = isPast(LEVELS, GOLF_AFTER, save);
  if (!open) return null;
  const level = golfForDate(today);
  const { best, tries } = golfResult(save, today);
  const shortest = level.best.keys.length;
  return (
    <li>
      <button
        type="button"
        className={suggested ? 'row-btn suggested' : 'row-btn'}
        onClick={() => onPlay(level.id, { kind: 'golf', date: today })}
        data-testid="golf"
        data-level={level.id}
      >
        <span>
          {t.golf}
          {suggested && <Suggested />}
        </span>
        <span className="row-sub">
          {best ? t.golfDone(best.totalKeys, shortest, tries) : t.golfOpen(shortest)}
        </span>
      </button>
    </li>
  );
}

/** Today, in the side column: the daily puzzles, review and this week's quests. */
export function Home({ save, today, now, queue, more, onPlay, dailySet, comeback = false }: HomeProps) {
  const reviewed = Math.min(REVIEWS_A_DAY, reviewedToday(save, today));
  const wait = untilNextDay(now);
  const counts = dailyCounts(save, today);
  const tiers = (['beginner', 'advanced'] as const).map((tier) => {
    const level = dailyPuzzle(POOLS[tier], tier, today);
    return { tier, level, open: extraOpen(level, save) };
  });
  const anyDaily = tiers.some((d) => d.open);
  const suggest = comeback ? undefined : nextOfToday(save, today, queue)?.row;
  const setOpen = isPast(LEVELS, DAILY_SET_AFTER, save);
  const locked: Locked[] = [
    ...tiers.filter((d) => !d.open).map((d) => ({ after: d.level.unlockAfter!, name: t.dailyName(d.tier) })),
    ...(setOpen ? [] : [{ after: DAILY_SET_AFTER, name: t.dailySetName }]),
    ...(isPast(LEVELS, GOLF_AFTER, save) ? [] : [{ after: GOLF_AFTER, name: t.golf }]),
  ];
  return (
    <>
      <section className="side-panel" aria-labelledby="today-h" data-testid="today">
        <h2 id="today-h" className="side-title">
          {t.today}
          {anyDaily && (
            <span className="side-note" data-testid="next-daily" title={t.todayHelp}>
              {t.nextIn(wait.h, wait.m)}
            </span>
          )}
        </h2>
        <ul className="rows">
          {tiers.map(({ tier, level, open }) => {
            if (!open) return null;
            const done = dailyResult(save, today, tier);
            return (
              <li key={tier}>
                <button
                  type="button"
                  className={suggest === `daily-${tier}` ? 'row-btn suggested' : 'row-btn'}
                  onClick={() => onPlay(level.id, { kind: 'daily', date: today, tier })}
                  data-testid={`daily-${tier}`}
                  data-level={level.id}
                >
                  <span>
                    {t.tier[tier]}: {loc(level.title)}
                    {suggest === `daily-${tier}` && <Suggested />}
                  </span>
                  <span className="row-sub">
                    {done ? t.dailyDone(done.stars, done.totalKeys) : t.dailyOpen(XP.daily)}
                  </span>
                </button>
              </li>
            );
          })}
          <GolfRow save={save} today={today} onPlay={onPlay} suggested={suggest === 'golf'} />
          {dailySet && setOpen && (
            <li>
              <button type="button" className="row-btn" onClick={dailySet.onPlay} data-testid="daily-set">
                <span>{t.dailySet}</span>
                <span className="row-sub">{dailySet.kpm ? t.dailySetDone(dailySet.kpm) : t.dailySetOpen}</span>
              </button>
            </li>
          )}
        </ul>
        <NextUnlock locked={locked} testid="today-next" />
        {counts.week > 0 && (
          <p className="small dim" data-testid="daily-counts">
            {t.dailyCounts(counts.week, counts.run)}
          </p>
        )}
        {anyDaily && (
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
        )}

        {queue.length + reviewed > 0 && (
          <div className="side-part" data-testid="review">
          <h3 className="side-sub">
            {t.review}
            <span className="side-note" data-testid="review-count">{r.count(reviewed, queue.length + reviewed, XP.review)}</span>
          </h3>
          {queue.length === 0 && (
            <p className="small dim">
              ✓ {r.allDone}{' '}
              {more && (
                <button type="button" className="btn" onClick={() => onPlay(more.levelId, reviewMode(more))} data-testid="more-review">
                  {r.oneMore}
                </button>
              )}
            </p>
          )}
          {!comeback && (
            <ul className="rows review-list">
              {queue.map((item) => {
                // After endless practice, "not used" or "last practiced" would not be true (stage 135).
                const why =
                  (item.reason.kind === 'due' || item.reason.kind === 'rusty') && item.reason.drilled
                    ? t.reviewDrilled
                    : item.reason.kind === 'missed'
                    ? t.reviewMissed(item.command, item.reason.misses, loc(levelById(item.reason.levelId)?.title ?? { en: '' }))
                    : item.reason.kind === 'rusty'
                      ? r.rusty(item.reason.daysSince)
                      : item.reason.kind === 'hinted'
                        ? r.hinted(loc(levelById(item.reason.levelId)?.title ?? { en: '' }))
                        : t.reviewDue(item.reason.daysSince);
                // From memory: the row must not say what the player is asked to remember.
                const what = item.blind ? r.memoryWhat : commandText(item.command);
                return (
                  <li key={item.command}>
                    <button
                      type="button"
                      className={suggest === `review-${item.command}` ? 'row-btn suggested' : 'row-btn'}
                      onClick={() => onPlay(item.levelId, reviewMode(item))}
                      data-testid={`review-${item.command}`}
                    >
                      <span>
                        <CodeText text={item.blind ? r.memoryTitle : t.reviewItem(item.command)} />
                        {suggest === `review-${item.command}` && <Suggested />}
                      </span>
                      <span className="row-sub">
                        {what && <span className="review-what">{what} · </span>}
                        <span data-testid="review-why">
                          <CodeText text={why} />
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          </div>
        )}
        <WeekQuests save={save} onPlay={onPlay} />
      </section>
    </>
  );
}

/** Real tasks, shown after the chapters. */
export function Tasks({ save, onPlay }: Pick<HomeProps, 'save' | 'onPlay'>) {
  // With every level done, the tasks are what is left to play.
  const levelsDone = LEVELS.every((l) => save.best[l.id]);
  const toDo = tasksToDo(save).length;
  // A long list of locked rows says nothing yet: the chapter that opens the first task tells of it.
  if (!TASKS.some((l) => extraOpen(l, save))) return null;
  return (
    <details className="chapter" open={levelsDone && toDo > 0} data-testid="tasks">
      <summary className="chapter-head">
        <h2 id="tasks-h" className="chapter-title">
          {t.tasks}
        </h2>
        <span className="chapter-meta">{t.tasksMeta(TASKS.filter((l) => save.best[l.id]).length, TASKS.length, toDo)}</span>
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
                {open && <span className="level-best">{stars ? strings.select.best(save.best[level.id]!.keys) : ''}</span>}
              </button>
            </li>
          );
        })}
      </ol>
    </details>
  );
}
