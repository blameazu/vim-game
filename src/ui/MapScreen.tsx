import { pathDone } from '../core/optional';
import type { LevelInfo } from '../core/types';
import type { SaveData } from '../core/storage';
import { firstUnfinished } from '../core/progress';
import { say, strings } from '../i18n';
import { pageStrings } from '../i18n/pages';

const t = pageStrings.map;

/** Where another player is: the chapter of the furthest level they finished. */
export interface MapPlayer {
  username: string;
  chapter: number;
}

export interface RouteMapProps {
  levels: readonly LevelInfo[];
  save: SaveData;
  /** Other players, from the progress board. */
  others: readonly MapPlayer[];
  /** The signed-in name, so the player is not listed twice. */
  me: string | null;
}

const SHOWN = 6;

/** The main path as a line of chapters: where the player is, and where everyone else is. */
export function RouteMap({ levels, save, others, me }: RouteMapProps) {
  const chapters = [...new Set(levels.map((l) => l.chapter))];
  const allDone = pathDone(levels, save);
  const here = allDone ? null : levels[firstUnfinished(levels, save)]!.chapter;
  return (
    <ol className="route" data-testid="map">
      {chapters.map((ch) => {
        const inChapter = levels.filter((l) => l.chapter === ch);
        const state = inChapter.every((l) => save.best[l.id]) ? 'done' : ch === here ? 'here' : 'ahead';
        const players = others.filter((p) => p.chapter === ch && p.username !== me);
        return (
          <li key={ch} className={`route-stop route-${state}`} data-testid={`map-chapter-${ch}`} data-state={state}>
            <span className="route-name">
              {ch}. {strings.chapters[ch] ?? ''}
              {state === 'done' && <span className="visually-hidden"> ({say('done', '已完成')})</span>}
            </span>
            {state === 'here' && (
              <span className="route-you" data-testid="map-you">
                {t.you}
              </span>
            )}
            {players.length > 0 && (
              <span className="route-players" data-testid={`map-players-${ch}`}>
                {players
                  .slice(0, SHOWN)
                  .map((p) => p.username)
                  .join(', ')}
                {players.length > SHOWN && t.more(players.length - SHOWN)}
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
