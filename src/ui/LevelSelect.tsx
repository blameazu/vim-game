import { useEffect } from 'react';
import type { Level } from '../core/types';
import type { SaveData } from '../core/storage';
import { bestStars, isUnlocked } from '../core/progress';
import { loc, strings } from '../i18n';
import { Stars } from './Stars';

const t = strings.select;

export interface LevelSelectProps {
  levels: readonly Level[];
  save: SaveData;
  onPlay: (id: string) => void;
}

export function LevelSelect({ levels, save, onPlay }: LevelSelectProps) {
  // Number keys start a level directly.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const n = Number(e.key);
      if (Number.isInteger(n) && n >= 1 && n <= levels.length && isUnlocked(levels, n - 1, save)) {
        e.preventDefault();
        onPlay(levels[n - 1]!.id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [levels, save, onPlay]);

  return (
    <main className="select" data-testid="level-select">
      <h2 className="panel-title">{t.heading}</h2>
      <ol className="level-list">
        {levels.map((level, i) => {
          const open = isUnlocked(levels, i, save);
          const stars = bestStars(level, save);
          const best = save.best[level.id];
          return (
            <li key={level.id}>
              <button
                type="button"
                className="level-card"
                disabled={!open}
                onClick={() => onPlay(level.id)}
                data-testid={`level-${level.id}`}
                title={open ? undefined : t.lockedHint}
              >
                <span className="level-num">{i + 1}</span>
                <span className="level-name">
                  {loc(level.title)}
                  <span className="level-keys">{level.newCommands.map((c) => c.keys).join(' ') || 'mix'}</span>
                </span>
                <span className="level-meta">
                  {open ? (
                    <>
                      <Stars count={stars} label={t.starsLabel(stars)} />
                      {best && <span className="dim small">{t.best(best.keys)}</span>}
                    </>
                  ) : (
                    <span className="dim">🔒 {t.locked}</span>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      <p className="dim small">{t.keysHelp} Or press 1–{levels.length}.</p>
    </main>
  );
}
