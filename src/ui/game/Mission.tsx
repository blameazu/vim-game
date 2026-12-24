import type { ReactNode } from 'react';
import type { Level } from '../../core/types';
import { loc } from '../../i18n';
import { pageStrings } from '../../i18n/pages';
import { CodeText } from '../CodeText';

const t = pageStrings.game;

export interface MissionProps {
  level: Level;
  /** One line above the mission: what the command of this review does, where the level does not say it. */
  reminder?: string;
  /** What the game's clipboard holds, in levels that use it. */
  clipboard: string | undefined;
  hintsShown: number;
  /** The new command acted out, beside the mission. Told when the player has begun. */
  demo?: (playing: boolean) => ReactNode;
  playing: boolean;
}

/** What to do in this level, its new commands and the hints asked for. */
export function Mission({ level, reminder, clipboard, hintsShown, demo, playing }: MissionProps) {
  // What the text above already explains is not listed a second time.
  const said = level.intro.map((line) => line.en).join(' ');
  const missing = level.newCommands.filter((c) => !said.includes(`\`${c.keys}\``));
  // The demonstration says one command's words itself.
  const unsaid = demo && missing.length === 1 ? [] : missing;

  return (
    <section className={demo ? 'panel mission mission-demo' : 'panel mission'} aria-labelledby="mission-h">
      <div className="mission-words">
        <h2 id="mission-h" className="panel-title">
          {t.mission}
        </h2>
        {reminder && (
          <p data-testid="reminder">
            <CodeText text={reminder} />
          </p>
        )}
        {level.intro.map((line, i) => (
          <p key={i}>
            <CodeText text={loc(line)} />
          </p>
        ))}
        {unsaid.length > 0 && (
          <ul className="new-commands">
            {unsaid.map((c) => (
              <li key={c.keys}>
                <kbd>{c.keys}</kbd> {loc(c.description)}
              </li>
            ))}
          </ul>
        )}
        {clipboard !== undefined && (
          <div className="clipboard" data-testid="clipboard">
            <span className="dim">{t.clipboard}</span>
            <pre style={{ minHeight: `calc(${(level.kind === 'edit' && level.copyTarget?.split('\n').length) || 1}lh + 1rem + 2px)` }}>{clipboard || <span className="dim">{t.clipboardEmpty}</span>}</pre>
          </div>
        )}
        {hintsShown > 0 && (
          <div className="hints" data-testid="hints">
            {level.hints.slice(0, hintsShown).map((h, i) => (
              <p key={i}>
                <span className="dim">{t.hintLabel(i + 1)}</span> <CodeText text={loc(h)} />
              </p>
            ))}
            <p className="dim small">{t.hintCap}</p>
          </div>
        )}
      </div>
      {demo?.(playing)}
    </section>
  );
}
