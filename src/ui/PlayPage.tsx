import { ghostFor } from '../core/ghost';
import { cheatSheet } from '../core/progress';
import type { SaveData } from '../core/storage';
import { LEVELS } from '../levels';
import { CheatSheet } from './CheatSheet';
import { GameScreen, type GameScreenProps } from './GameScreen';
import { LevelBoardPanel } from './LevelBoardPanel';
import type { Go } from './NavBar';
import type { Cloud } from './useCloud';

export interface PlayPageProps extends Omit<GameScreenProps, 'sidePanel' | 'ghost'> {
  cloud: Cloud;
  go: Go;
  save: SaveData;
  hasBoard: boolean;
  /** A review from memory: no ghost, which would show the way. */
  fromMemory: boolean;
}

/** The game with your best run as its ghost, and beside it the level's board and the commands learned so far. */
export function PlayPage({ cloud, go, save, hasBoard, fromMemory, ...game }: PlayPageProps) {
  const { level } = game;
  return (
    <GameScreen
      {...game}
      ghost={fromMemory ? null : ghostFor(save, level)}
      sidePanel={
        <>
          {hasBoard && <LevelBoardPanel cloud={cloud} go={go} level={level} save={save} size={3} testId="level-board" />}
          <CheatSheet entries={cheatSheet(LEVELS, save, level.id)} />
        </>
      }
    />
  );
}
