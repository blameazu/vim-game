import { useMemo } from 'react';
import { dailyResult, shareText } from '../core/daily';
import { reviewOutcome } from '../core/review';
import { finishedLevels } from '../core/scores';
import { LEVELS } from '../levels/outline';
import { commandCount } from '../core/way';
import { wholeLevel } from '../levels/whole';
import { AccountAsk, accountAskOff } from './AccountAsk';
import { naiveKeys } from '../core/naive';
import { golfResult, golfShareText } from '../core/golf';
import type { Settings } from '../core/settings';
import type { SaveData } from '../core/storage';
import type { LevelInfo } from '../core/types';
import { strings } from '../i18n';
import { GrowthNote, ResultMonk } from './Dojo';
import { FeedbackForm } from './FeedbackForm';
import { LevelBoardPanel } from './LevelBoardPanel';
import { CodeText } from './CodeText';
import { ChapterCard, EndlessInvite, type KeysSaved } from './Milestone';
import type { Go } from './NavBar';
import { ReportProblem } from './ReportProblem';
import { ResultScreen, type ResultScreenProps } from './ResultScreen';
import type { Screen } from './routes';
import { ShareBox } from './ShareBox';
import { StatsAsk } from './StatsAsk';
import type { Cloud } from './useCloud';
import { siteUrl } from './address';

export interface ResultPageProps extends Omit<ResultScreenProps, 'level' | 'record' | 'known' | 'improvedFrom' | 'again' | 'rankUp' | 'scene' | 'milestone' | 'extra' | 'footer' | 'onEndless'> {
  screen: Extract<Screen, { name: 'result' }>;
  level: LevelInfo;
  save: SaveData;
  settings: Settings;
  look: Settings['look'];
  cloud: Cloud;
  go: Go;
  hasBoard: boolean;
  /** Reviews still open today, after this play. */
  reviewsLeft: number;
  /** Today's reviews are done and more are due: one more, for a player who wants it. */
  onMoreReview?: () => void;
  onStats: (on: boolean) => void;
  onEndless: () => void;
  onTask: (id: string) => void;
  /** Practice a chapter's commands in endless practice (stage 65). */
  onDrill: (chapter: number) => void;
}

/** Chapters whose end asks for anonymous stats again. Not 2: its end already invites to endless practice. */
const ASK_STATS_AFTER = [3, 8];

/** Chapters whose end offers an account to a player who has not answered. It was every chapter, five times in three days (stage 111). */
const ASK_ACCOUNT_AFTER = [1, 4, 9, 16, 25];

/** What the chapter's commands saved the player, over the levels that the first keys alone can do. Null when that is nothing. */
function keysSaved(chapter: number, save: SaveData): KeysSaved | null {
  const sum = { levels: 0, naive: 0, you: 0 };
  for (const info of LEVELS) {
    const you = save.best[info.id]?.keys;
    const naive = info.chapter === chapter && you ? naiveKeys(wholeLevel(info)) : null;
    if (!naive) continue;
    sum.levels++;
    sum.naive += naive.keys;
    sum.you += you!;
  }
  return sum.you < sum.naive ? sum : null;
}

/** The result of a play with everything around it: what it gave, what to share, the board and the questions. */
export function ResultPage({ screen, save, settings, look, cloud, go, hasBoard, reviewsLeft, onMoreReview, onStats, onEndless, onTask, onDrill, level: info, ...result }: ResultPageProps) {
  const level = wholeLevel(info);
  const { mode, record } = screen;
  // After the first level, then at the end of two chapters far apart. No answer after that is an answer; the settings have it too.
  const asks = cloud.enabled && settings.stats === null && !mode && (Object.keys(save.best).length <= 1 || ASK_STATS_AFTER.includes(screen.chapterDone?.chapter ?? -1));
  const ended = screen.chapterDone?.chapter;
  const saved = useMemo(() => (ended === undefined ? null : keysSaved(ended, save)), [ended, save]);
  let extra: React.ReactNode = null;
  if (mode?.kind === 'daily') {
    const best = dailyResult(save, mode.date, mode.tier) ?? record;
    extra = <ShareBox text={shareText({ date: mode.date, tier: mode.tier, record: best, level, url: siteUrl() })} />;
  } else if (mode?.kind === 'golf') {
    const { best, tries } = golfResult(save, mode.date);
    const keys = best?.totalKeys ?? record.totalKeys;
    extra = <ShareBox text={golfShareText({ date: mode.date, keys, shortest: level.best.keys.length, tries: Math.max(1, tries), url: siteUrl() })} />;
  } else if (mode?.kind === 'review') {
    const outcome = reviewOutcome(record);
    extra = (
      <p className="dim" data-testid="review-note">
        <CodeText text={outcome === 'good' ? strings.result.practiceDone : outcome === 'otherWay' ? strings.result.practiceOtherWay(mode.command) : strings.result.practiceAgain} />
        {mode.blind && outcome !== 'otherWay' && <> <CodeText text={strings.result.practiceWas(mode.command)} /></>}
        {reviewsLeft === 0 && ` ${strings.review.allDone} `}
        {reviewsLeft === 0 && onMoreReview && (
          <button type="button" className="btn" onClick={onMoreReview} data-testid="more-review">
            {strings.review.oneMore}
          </button>
        )}
      </p>
    );
  }
  // At the end of a chapter there is something to lose. One question at a time, and never again after a no.
  const done = finishedLevels(save, LEVELS).length;
  const askAccount = cloud.enabled && !cloud.account && ASK_ACCOUNT_AFTER.includes(screen.chapterDone?.chapter ?? -1) && !screen.invite && !accountAskOff();
  return (
    <ResultScreen
      {...result}
      level={level}
      record={record}
      known={screen.known}
      again={!!screen.again}
      {...(screen.improvedFrom === undefined ? {} : { improvedFrom: screen.improvedFrom })}
      rankUp={mode?.kind !== 'golf' && screen.growth.rankAfter > screen.growth.rankBefore}
      scene={settings.terminal ? null : <ResultMonk change={screen.growth} earned={screen.earned} save={save} look={look} glad={record.stars === 3} />}
      extra={
        <>
          {/* The daily shortest gives no XP: no growth note. */}
          {screen.invite && <EndlessInvite onEndless={onEndless} />}
          {mode?.kind !== 'golf' && <GrowthNote change={screen.growth} earned={screen.earned} quests={screen.quests} save={save} />}
          {extra}
          {askAccount && <AccountAsk done={done} go={go} />}
        </>
      }
      {...(screen.chapterDone ? { milestone: <ChapterCard done={screen.chapterDone} saved={saved} learned={commandCount(LEVELS, save).learned} onTask={onTask} onRealVim={() => go({ name: 'realVim' })} {...(screen.invite ? {} : { onDrill })} /> } : {})}
      {...(screen.invite ? { onEndless } : {})}
      footer={
        <>
          {/* Not in the first chapter: five players with the same three keys tell a beginner nothing. */}
          {hasBoard && (mode || level.chapter > 0) && <LevelBoardPanel cloud={cloud} go={go} level={level} save={save} size={5} testId="result-board" />}
          {asks && !askAccount && <StatsAsk onAnswer={onStats} />}
          <div className="result-end">
            <FeedbackForm cloud={cloud} level={level.id} />
            <ReportProblem level={level} keys={record.keys.map((k) => k.key)} />
          </div>
        </>
      }
    />
  );
}
