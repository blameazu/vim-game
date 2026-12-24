import { useLayoutEffect, type ReactNode } from 'react';
import type { Level } from '../../core/types';
import type { WayOn } from '../../core/wayOn';
import { loc } from '../../i18n';
import { pageStrings } from '../../i18n/pages';
import { CodeText } from '../CodeText';
import { KeyChips } from '../KeyChips';

const t = pageStrings.game;

export interface MissionProps {
  level: Level;
  /** One line above the mission: what the command of this review does, where the level does not say it. */
  reminder?: string;
  /** What the game's clipboard holds, in levels that use it. */
  clipboard: string | undefined;
  hintsShown: number;
  /** The number of the last hint, which is `way`: the keys from where the player is. */
  lastHint: number;
  way: WayOn | null;
  /** The new command acted out, beside the mission. Told when the player has begun. */
  demo?: (playing: boolean) => ReactNode;
  playing: boolean;
}

/** What to do in this level, its new commands and the hints asked for. */
export function Mission({ level, reminder, clipboard, hintsShown, lastHint, way, demo, playing }: MissionProps) {
  // What the text above already explains is not listed a second time.
  const said = level.intro.map((line) => line.en).join(' ');
  const missing = level.newCommands.filter((c) => !said.includes(`\`${c.keys}\``));
  // The demonstration says one command's words itself.
  const unsaid = demo && missing.length === 1 ? [] : missing;

  // A hint opens above the editor. On a small screen that pushes the text under the bar: scroll it back, but keep the hint.
  useLayoutEffect(() => {
    if (hintsShown === 0) return;
    const box = (selector: string) => document.querySelector(selector)?.getBoundingClientRect();
    const editor = box('.game .cm-editor');
    const hints = box('.game .hints');
    if (!editor || !hints) return;
    const hidden = editor.bottom - (window.innerHeight - (box('.game .dock')?.height ?? 0));
    if (hidden > 0) window.scrollBy(0, Math.max(0, Math.min(hidden, hints.top - 8)));
  }, [hintsShown, way]);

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
            {/* The keys from here say it all: without the first two hints the editor stays on a small screen. */}
            {(way ? [] : level.hints.slice(0, hintsShown)).map((h, i) => (
              <p key={i}>
                <span className="dim">{t.hintLabel(i + 1)}</span> <CodeText text={loc(h)} />
              </p>
            ))}
            {way && (
              <div data-testid="way-on">
                <span className="dim">{way.restart ? t.hintRestart : t.hintFromHere}</span>
                <KeyChips keys={way.keys} testId="way-on-keys" />
              </div>
            )}
            <p className="dim small">{t.hintCap}{hintsShown < lastHint ? '' : ` ${t.hintAgain}`}</p>
          </div>
        )}
      </div>
      {demo?.(playing)}
    </section>
  );
}
