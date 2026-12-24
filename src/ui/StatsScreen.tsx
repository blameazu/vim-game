import type { SaveData } from '../core/storage';
import { solvedDailies, toPractice, topCommands, trend } from '../core/stats';
import { LEVELS, TASKS, levelById } from '../levels/outline';
import { hasProgress } from '../core/whoPlayed';
import { say } from '../i18n';
import { FirstStep } from './FirstStep';
import { bestStars } from '../core/progress';
import { pageStrings } from '../i18n/pages';
import { CodeText } from './CodeText';

const t = pageStrings.stats;

export interface StatsScreenProps {
  save: SaveData;
  today: string;
  onPlay: (id: string) => void;
  /** There are accounts, and nobody is signed in. */
  canSignIn: boolean;
}

/** The records tab of the player's page. */
export function StatsScreen({ save, today, onPlay, canSignIn }: StatsScreenProps) {
  if (!hasProgress(save))
    return (
      <div className="stats" data-testid="stats">
        <FirstStep what={say('Your levels, stars, most used commands and the last 7 days show up here after your first level.', '過了第一關，這裡就會有你的關卡、星星、最常用的指令和最近 7 天。')} onPlay={onPlay} canSignIn={canSignIn} />
      </div>
    );
  const top = topCommands(save, 5);
  const days = trend(save, levelById, today, 7);
  const practice = toPractice(save, levelById, 3);
  const finished = save.records.filter((r) => r.completed).length;
  const maxUses = Math.max(1, ...top.map((c) => c.uses));
  const tiles: readonly [keyof typeof t.names, number, number?][] = [
    ['levels', LEVELS.filter((l) => save.best[l.id]).length, LEVELS.length],
    ['stars', LEVELS.reduce((n, l) => n + bestStars(l, save), 0), LEVELS.length * 3],
    ['tasks', TASKS.filter((l) => save.best[l.id]).length, TASKS.length],
    ['dailies', solvedDailies(save)],
    ['finished', finished],
  ];
  const phrases = pageStrings.coach.command as Record<string, string | undefined>;

  return (
    <div className="stats" data-testid="stats">
      <section className="block" aria-labelledby="summary-h" data-testid="stats-summary">
        <h2 id="summary-h" className="block-title">
          {t.summary}
        </h2>
        <dl className="stat-tiles">
          {tiles.map(([name, n, of]) => (
            <div key={name} data-testid={`stat-${name}`}>
              <dt>{t.names[name]}</dt>
              <dd>
                <strong>{n}</strong>
                {of !== undefined && <span className="dim small"> / {of}</span>}
              </dd>
              {of !== undefined && (
                <span className="lead-track" aria-hidden="true">
                  <span style={{ width: `${(n / of) * 100}%` }} />
                </span>
              )}
            </div>
          ))}
        </dl>
      </section>

      <section className="block" aria-labelledby="practice-h" data-testid="stats-practice">
        <h2 id="practice-h" className="block-title">
          {t.practice}
        </h2>
        {practice.length === 0 ? (
          <p className="dim">{t.practiceEmpty}</p>
        ) : (
          <ol>
            {practice.map((c) => (
              <li key={c}>
                <CodeText text={t.practiceWhy(c, phrases[c] ?? '')} />
              </li>
            ))}
          </ol>
        )}
      </section>

      <section className="block" aria-labelledby="top-h" data-testid="stats-top">
        <h2 id="top-h" className="block-title">
          {t.top}
        </h2>
        {top.length === 0 ? (
          <p className="dim">{t.topEmpty}</p>
        ) : (
          <table className="bar-table">
            <tbody>
              {top.map((c) => (
                <tr key={c.command}>
                  <th scope="row">
                    <code>{c.command}</code>
                  </th>
                  <td className="bar-cell">
                    <span className="bar" style={{ width: `${(c.uses / maxUses) * 100}%` }} aria-hidden="true" />
                  </td>
                  <td className="dim small bar-value">{t.uses(c.uses)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="block" aria-labelledby="trend-h" data-testid="stats-trend">
        <h2 id="trend-h" className="block-title">
          {t.trend}
        </h2>
        <p className="dim small">{t.trendHelp}</p>
        <table className="bar-table">
          <tbody>
            {days.map((d) => (
              <tr key={d.date}>
                <th scope="row" className="dim small">
                  {d.date.slice(5)}
                </th>
                <td className="bar-cell">
                  {d.efficiency !== null && <span className="bar" style={{ width: `${d.efficiency}%` }} aria-hidden="true" />}
                </td>
                <td className="small bar-value">{d.efficiency === null ? <span className="dim">{t.noPlays}</span> : `${d.efficiency}% · ${t.plays(d.plays)}`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
