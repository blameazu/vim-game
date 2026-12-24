import { useLayoutEffect, useRef } from 'react';
import { keysForStars, parOf } from '../../core/scoring';
import { textEquals } from '../../core/goals';
import { pairLines } from '../../core/diff';
import type { Belt } from '../../core/growth';
import type { EditLevel, Level } from '../../core/types';
import type { EngineMode } from '../../editor/engine';
import { strings } from '../../i18n';
import { pageStrings } from '../../i18n/pages';
import { CodeText } from '../CodeText';
import { Monk } from '../Monk';
import { Spoken } from '../Spoken';

const t = pageStrings.game;

/** Edit levels: how many lines are right, then what is left to do once all are. */
function editStatus(level: EditLevel, lines: readonly string[], mode: EngineMode): string {
  if (textEquals(lines, level.target)) return level.requireWq ? t.nowWq : level.copyTarget !== undefined && mode === 'normal' ? t.nowCopy : t.nowEsc;
  // "0 of 1 line right" tells a beginner nothing.
  if (level.target.length === 1 && lines.length === 1) return mode === 'insert' ? t.typing : t.notYet;
  return t.linesRight(pairLines(lines, level.target).filter((from, i) => from !== null && lines[from] === level.target[i]).length, Math.max(lines.length, level.target.length));
}

/**
 * The keys used so far on a bar that ends where 2 stars end, with a mark where 3 stars end.
 * The status bar says the same in words, so this is only for the eye.
 */
function KeyBudget({ used, recommended, stars }: { used: number; recommended: number; stars: number }) {
  const end = keysForStars(2, recommended);
  return (
    <div className="budget" data-testid="key-budget" data-stars={stars} aria-hidden="true">
      <span className="budget-used" style={{ width: `${Math.min(100, (used / end) * 100)}%` }} />
      {end > recommended && <span className="budget-mark" style={{ left: `${(recommended / end) * 100}%` }} />}
    </div>
  );
}

export interface DockProps {
  level: Level;
  mode: EngineMode;
  lines: readonly string[];
  keyCount: number;
  goalsDone: number;
  goalTotal: number;
  /** The stars this try still earns. */
  starsNow: number;
  /** The start of a command Vim is waiting to finish, like `d`. */
  waiting: string;
  /** Targets reached in a row without a wasted key. */
  streak: number;
  /** The keys of the best finish, while racing it. */
  ghostKeys: number | null;
  monk?: { gi: string; belt: Belt; label: string };
  /** Why the last key did nothing; `bump` counts them, so the same message moves again. */
  hint: string | null;
  bump: number;
  /** What a new command did, the first time it is used; `typing`: it starts Insert mode. */
  firstUse: { text: string; typing: boolean } | null;
}

/** Under the editor, and in view under a long text: the mode, the keys used and what just went wrong. */
export function Dock({ level, mode, lines, keyCount, goalsDone, goalTotal, starsNow, waiting, streak, ghostKeys, monk, hint, bump, firstUse }: DockProps) {
  const practice = level.kind === 'edit' && !!level.practice;
  const complete = goalsDone >= goalTotal;
  const modeText = mode === 'prompt' ? '-- COMMAND --' : `-- ${mode.toUpperCase()} --`;
  const dock = useRef<HTMLDivElement>(null);
  // Vim's own last line (E486, recording @a) sticks above this one: it needs to know how high this is.
  useLayoutEffect(() => {
    const el = dock.current!;
    const tell = () => el.parentElement?.style.setProperty('--dock-height', getComputedStyle(el).position === 'sticky' ? `${el.offsetHeight}px` : '0px');
    tell();
    const watch = new ResizeObserver(tell);
    watch.observe(el);
    window.addEventListener('resize', tell);
    return () => {
      watch.disconnect();
      window.removeEventListener('resize', tell);
    };
  }, []);
  const progress = practice ? strings.sandbox.status : complete ? t.done : level.kind === 'move' ? t.goalProgress(goalsDone, goalTotal) + (level.scroll ? ` · ${t.onLine(level.goals[goalsDone]!.line + 1)}` : '') : editStatus(level, lines, mode);
  return (
    <div className="dock" ref={dock}>
      <Spoken text={`${modeText} ${progress}`} />
      {!practice && <KeyBudget used={keyCount} recommended={parOf(level)} stars={starsNow} />}
      <div className="status-row">
        {monk && (
          // The monk follows the Vim mode: palms together in Normal, brush up in Insert, a cheer on the finish.
          <span className="companion" data-testid="companion">
            <Monk pose={complete ? 'cheer' : mode === 'insert' ? 'insert' : 'normal'} gi={monk.gi} belt={monk.belt} scale={3} label={monk.label} />
          </span>
        )}
        <div className="status-bar">
          <span className="mode-group">
            <span className="mode" data-testid="mode">
              {modeText}
            </span>
            {waiting && (
              <span className="waiting" title={t.waiting} data-testid="waiting">
                {' '}
                {waiting}…
              </span>
            )}
          </span>
          <span data-testid="goal-progress">
            {progress}
          </span>
          {streak > 1 && (
            <span className="streak" title={t.streak(streak)} data-testid="streak">
              <span key={streak} className="streak-pop">
                ×{streak}
              </span>
              {' '}{t.streakShort}
            </span>
          )}
          <span>
            {t.keys}{strings.colon}<strong data-testid="key-count">{keyCount}</strong>
            {!practice && (
              <span className="dim" data-testid="stars-now" data-stars={starsNow}>
                {' '}
                · {starsNow >= 2 ? t.starsNow(starsNow, keysForStars(starsNow as 2 | 3, parOf(level))) : t.oneStar}
              </span>
            )}
            {ghostKeys !== null && (
              <span className="dim ghost-label" data-testid="ghost-keys">
                {' '}
                · {t.ghostKeys(ghostKeys)}
              </span>
            )}
          </span>
        </div>
      </div>

      <p className="hint" data-testid="hint" aria-live="polite">
        {hint ? (
          <span key={bump} className="hint-bump">
            ⓘ <CodeText text={hint} />
          </span>
        ) : firstUse ? (
          <span className="first-use" data-testid="first-use">
            <CodeText text={firstUse.typing && mode === 'insert' ? `${firstUse.text}${strings.stop}${t.thenEsc}` : firstUse.text} />
          </span>
        ) : (
          ' '
        )}
      </p>
    </div>
  );
}
