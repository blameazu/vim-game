import { useEffect } from 'react';
import type { Level } from '../core/types';
import type { SaveData } from '../core/storage';
import { bestStars, firstUnfinished, isUnlocked } from '../core/progress';
import { strings } from '../i18n';

const t = strings.map;

/** Where another player is: the chapter of the furthest level they finished. */
export interface MapPlayer {
  username: string;
  chapter: number;
}

export interface MapScreenProps {
  levels: readonly Level[];
  save: SaveData;
  onPlay: (id: string) => void;
  onBack: () => void;
  /** Other players (from the leaderboard), when the build has a server. */
  others?: readonly MapPlayer[] | null;
  /** The signed-in name, so the player is not listed twice. */
  me?: string | null;
}

const SHOWN = 4;

/** The main path as a route: one stop per chapter, the player's position, and other players. */
export function MapScreen({ levels, save, onPlay, onBack, others, me }: MapScreenProps) {
  const chapters = [...new Set(levels.map((l) => l.chapter))];
  const allDone = levels.every((l) => save.best[l.id]);
  const here = allDone ? null : levels[firstUnfinished(levels, save)]!.chapter;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onBack();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onBack]);

  return (
    <main className="map" data-testid="map">
      <header className="game-header">
        <button type="button" className="btn btn-quiet" onClick={onBack}>
          ← {strings.game.levels}
        </button>
        <h1 className="game-title">{t.heading}</h1>
      </header>
      <p className="dim">{allDone ? t.allDone : t.help}</p>
      <ol className="map-path">
        {chapters.map((ch, n) => {
          const inChapter = levels.map((l, i) => ({ l, i })).filter(({ l }) => l.chapter === ch);
          const done = inChapter.filter(({ l }) => save.best[l.id]).length;
          const stars = inChapter.reduce((s, { l }) => s + bestStars(l, save), 0);
          const target = inChapter.find(({ l, i }) => !save.best[l.id] && isUnlocked(levels, i, save)) ?? inChapter.find(({ i }) => isUnlocked(levels, i, save));
          const state = done === inChapter.length ? 'done' : ch === here ? 'here' : target ? 'open' : 'locked';
          const players = (others ?? []).filter((p) => p.chapter === ch && p.username !== me);
          return (
            <li key={ch} className={`map-stop map-${state}`} style={{ ['--map-shift' as string]: `${[0, 1, 2, 1][n % 4]! * 18}%` }} data-testid={`map-chapter-${ch}`} data-state={state}>
              <button type="button" className="map-node" disabled={!target} onClick={() => target && onPlay(target.l.id)}>
                <span className="map-mark" aria-hidden="true">
                  {state === 'done' ? '✓' : state === 'here' ? '▶' : state === 'locked' ? '·' : '○'}
                </span>
                <span className="map-name">
                  {ch}. {strings.chapters[ch] ?? ''}
                  <span className="map-meta">
                    {t.progress(done, inChapter.length, stars, inChapter.length * 3)}
                    {state === 'locked' && ` · ${t.locked}`}
                  </span>
                </span>
              </button>
              {state === 'here' && (
                <span className="map-you" data-testid="map-you">
                  {t.you}
                </span>
              )}
              {players.length > 0 && (
                <span className="map-players" data-testid={`map-players-${ch}`}>
                  {players
                    .slice(0, SHOWN)
                    .map((p) => p.username)
                    .join(', ')}
                  {players.length > SHOWN && ` ${t.more(players.length - SHOWN)}`}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </main>
  );
}
