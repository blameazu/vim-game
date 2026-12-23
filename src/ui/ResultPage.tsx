import { dailyResult, shareText } from '../core/daily';
import { golfResult, golfShareText } from '../core/golf';
import type { Settings } from '../core/settings';
import type { SaveData } from '../core/storage';
import { strings } from '../i18n';
import { GrowthNote } from './Dojo';
import { FeedbackForm } from './FeedbackForm';
import { LevelBoardPanel } from './LevelBoardPanel';
import { ChapterCard, EndlessInvite } from './Milestone';
import { ReportProblem } from './ReportProblem';
import { ResultScreen, type ResultScreenProps } from './ResultScreen';
import type { Screen } from './routes';
import { ShareBox } from './ShareBox';
import { StatsAsk } from './StatsAsk';
import type { Cloud } from './useCloud';
import { siteUrl } from './useRouter';

export interface ResultPageProps extends Omit<ResultScreenProps, 'record' | 'known' | 'improvedFrom' | 'rankUp' | 'milestone' | 'extra' | 'footer' | 'onEndless'> {
  screen: Extract<Screen, { name: 'result' }>;
  save: SaveData;
  settings: Settings;
  look: Settings['look'];
  cloud: Cloud;
  hasBoard: boolean;
  /** Reviews still open today, after this play. */
  reviewsLeft: number;
  onStats: (on: boolean) => void;
  onEndless: () => void;
  onTask: (id: string) => void;
}

/** The result of a play with everything around it: what it gave, what to share, the board and the questions. */
export function ResultPage({ screen, save, settings, look, cloud, hasBoard, reviewsLeft, onStats, onEndless, onTask, ...result }: ResultPageProps) {
  const { level } = result;
  const { mode, record } = screen;
  let extra: React.ReactNode = null;
  if (mode?.kind === 'daily') {
    const best = dailyResult(save, mode.date, mode.tier) ?? record;
    extra = <ShareBox text={shareText({ date: mode.date, tier: mode.tier, record: best, level, url: siteUrl() })} />;
  } else if (mode?.kind === 'golf') {
    const { best, tries } = golfResult(save, mode.date);
    const keys = best?.totalKeys ?? record.totalKeys;
    extra = <ShareBox text={golfShareText({ date: mode.date, keys, shortest: level.best.keys.length, tries: Math.max(1, tries), url: siteUrl() })} />;
  } else if (mode?.kind === 'review') {
    const good = record.stars === 3 && record.hintsUsed === 0;
    extra = (
      <p className="dim" data-testid="review-note">
        {good ? strings.result.practiceDone : strings.result.practiceAgain}
        {reviewsLeft === 0 && ` ${strings.review.allDone}`}
      </p>
    );
  }
  return (
    <ResultScreen
      {...result}
      record={record}
      known={screen.known}
      {...(screen.improvedFrom === undefined ? {} : { improvedFrom: screen.improvedFrom })}
      rankUp={mode?.kind !== 'golf' && screen.growth.rankAfter > screen.growth.rankBefore}
      extra={
        <>
          {/* The daily shortest gives no XP: no growth note. */}
          {screen.invite && <EndlessInvite onEndless={onEndless} />}
          {mode?.kind !== 'golf' && <GrowthNote change={screen.growth} earned={screen.earned} quests={screen.quests} save={save} look={look} terminal={settings.terminal} />}
          {extra}
        </>
      }
      {...(screen.chapterDone ? { milestone: <ChapterCard done={screen.chapterDone} onTask={onTask} /> } : {})}
      {...(screen.invite ? { onEndless } : {})}
      footer={
        <>
          {hasBoard && <LevelBoardPanel cloud={cloud} level={level} save={save} size={5} testId="result-board" />}
          {cloud.enabled && settings.stats === null && <StatsAsk onAnswer={onStats} />}
          <FeedbackForm cloud={cloud} level={level.id} />
          <ReportProblem level={level} keys={record.keys.map((k) => k.key)} />
        </>
      }
    />
  );
}
