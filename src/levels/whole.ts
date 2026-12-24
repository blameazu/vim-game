import type { Level, LevelInfo } from '../core/types';
import { levelById } from '.';

/** The whole level for what the home screen knows of it. Rounds made on the spot (kata, daily shortest, free practice) are whole already. */
export function wholeLevel(info: LevelInfo): Level {
  const level = 'text' in info ? (info as Level) : levelById(info.id);
  if (!level) throw new Error(`No level ${info.id}.`);
  return level;
}
