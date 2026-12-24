import { useCallback, useMemo } from 'react';
import { answerOf, strugglesWith } from '../core/answer';
import { fromMemory } from '../core/fromMemory';
import { ghostFor } from '../core/ghost';
import { cheatSheet } from '../core/progress';
import type { SaveData } from '../core/storage';
import type { Level, LevelInfo, PlayRecord } from '../core/types';
import { strings } from '../i18n';
import { LEVELS } from '../levels/outline';
import { DEMOS } from '../levels/demos';
import { wholeLevel } from '../levels/whole';
import { CheatSheet } from './CheatSheet';
import { DemoPanel } from './DemoPanel';
import { GameScreen, type GameScreenProps } from './GameScreen';
import { LevelBoardPanel } from './LevelBoardPanel';
import type { Go } from './NavBar';
import type { Cloud } from './useCloud';

export interface PlayPageProps extends Omit<GameScreenProps, 'level' | 'answerTo' | 'sidePanel' | 'ghost' | 'struggling' | 'onComplete' | 'onAbandon'> {
  level: LevelInfo;
  /** As in GameScreen, with the whole level: the home screen knows only a part of it. */
  onComplete: (record: PlayRecord, level: Level) => void;
  onAbandon: (record: PlayRecord, level: Level) => void;
  cloud: Cloud;
  go: Go;
  save: SaveData;
  hasBoard: boolean;
  /** The command of a review from memory: nothing says which it is, and no ghost shows the way. */
  memoryOf: string | null;
}

/** The game with your best run as its ghost, and beside it the level's board and the commands learned so far. */
export function PlayPage({ cloud, go, save, hasBoard, memoryOf, level: info, onComplete, onAbandon, ...game }: PlayPageProps) {
  // Built once: a new level object is a new level.
  const level = useMemo(() => {
    const whole = wholeLevel(info);
    return memoryOf ? fromMemory(whole, memoryOf, { en: strings.review.memoryLevel }, { en: strings.review.memoryMission }) : whole;
  }, [info, memoryOf]);
  const complete = useCallback((record: PlayRecord) => onComplete(record, level), [onComplete, level]);
  const demo = memoryOf ? undefined : DEMOS[level.id];
  return (
    <GameScreen
      {...game}
      level={level}
      answerTo={(record) => answerOf(record, save.best[level.id], save.records)}
      onComplete={complete}
      struggling={strugglesWith(level.id, save.best[level.id], save.records)}
      onAbandon={(record) => onAbandon(record, level)}
      ghost={memoryOf ? null : ghostFor(save, level)}
      {...(demo ? { demo: (playing: boolean) => <DemoPanel levelId={level.id} demo={demo} newCommands={level.newCommands} auto={!save.best[level.id]} playing={playing} /> } : {})}
      sidePanel={
        <>
          {/* Something to beat, for who comes back to a finished level. The first time it is only one more thing to read. */}
          {hasBoard && save.best[level.id] && <LevelBoardPanel cloud={cloud} go={go} level={level} save={save} size={3} testId="level-board" />}
          {Object.keys(save.best).length > 0 && <CheatSheet entries={cheatSheet(LEVELS, save, level.id)} />}
        </>
      }
    />
  );
}
