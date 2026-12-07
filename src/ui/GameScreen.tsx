import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { KeyStroke, Level, PlayRecord } from '../core/types';
import { CommandGate } from '../core/commands';
import { classifyKeyEvent } from '../core/keys';
import { starsFor } from '../core/scoring';
import { VimEditor, type KeyDecision } from '../editor/VimEditor';
import { loc, strings } from '../i18n';
import { KeyChips } from './KeyChips';
import { CodeText } from './CodeText';

const t = strings.game;

export interface GameScreenProps {
  level: Level;
  /** 1-based position in the level list, shown in the title. */
  levelNumber: number;
  onComplete: (record: PlayRecord) => void;
  /** Called when an unfinished attempt with at least one key ends. */
  onAbandon: (record: PlayRecord) => void;
  onRestart: () => void;
  onExit: () => void;
}

/** Delay before the result screen, so the player sees the last move land. */
const FINISH_DELAY_MS = 600;

export function GameScreen({ level, levelNumber, onComplete, onAbandon, onRestart, onExit }: GameScreenProps) {
  const [keys, setKeys] = useState<KeyStroke[]>([]);
  const [goalsDone, setGoalsDone] = useState(0);
  const [mode, setMode] = useState('normal');
  const [hint, setHint] = useState<string | null>(null);
  const [focused, setFocused] = useState(true);

  const gate = useMemo(() => new CommandGate(level.allowed), [level]);
  const startedAt = useRef({ wall: new Date().toISOString(), perf: performance.now() });
  const keysRef = useRef<KeyStroke[]>([]);
  const finished = useRef(false);

  const makeRecord = useCallback(
    (completed: boolean): PlayRecord => {
      const total = keysRef.current.length;
      return {
        levelId: level.id,
        levelVersion: level.version,
        startedAt: startedAt.current.wall,
        keys: keysRef.current,
        totalKeys: total,
        stars: starsFor(completed, total, level.recommended.keys.length),
        completed,
      };
    },
    [level],
  );

  // Save unfinished attempts when leaving or restarting.
  const abandonRef = useRef(onAbandon);
  abandonRef.current = onAbandon;
  useEffect(
    () => () => {
      if (!finished.current && keysRef.current.length > 0) abandonRef.current(makeRecord(false));
    },
    [makeRecord],
  );

  // F2 restarts even when the editor does not have focus.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'F2') {
        e.preventDefault();
        onRestart();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onRestart]);

  const filterKey = useCallback(
    (e: KeyboardEvent): KeyDecision => {
      const c = classifyKeyEvent(e);
      const block = (message: string | null, preventDefault = true): KeyDecision => {
        if (preventDefault) e.preventDefault();
        if (message) setHint(message);
        return 'block';
      };
      switch (c.kind) {
        case 'ignore':
          return 'pass';
        case 'restart':
          e.preventDefault();
          onRestart();
          return 'block';
        case 'ime':
          return block(t.ime);
        case 'arrow':
          return block(t.arrows);
        case 'modified':
          // Leave browser shortcuts alone; just keep them away from Vim.
          return block(t.modified, false);
        case 'other':
          if (/^F\d+$/.test(c.name)) return block(null, false);
          return block(t.blockedOther(c.name, level.allowed));
        case 'key': {
          if (finished.current) return block(null);
          if (gate.feed(c.key) === 'block') return block(t.blocked(c.key, level.allowed));
          const stroke = { key: c.key, t: Math.round(performance.now() - startedAt.current.perf) };
          keysRef.current = [...keysRef.current, stroke];
          setKeys(keysRef.current);
          setHint(null);
          return 'pass';
        }
      }
    },
    [gate, level, onRestart],
  );

  const onGoalsDone = useCallback(
    (done: number) => {
      setGoalsDone(done);
      if (done >= level.goals.length && !finished.current) {
        finished.current = true;
        const record = makeRecord(true);
        window.setTimeout(() => onComplete(record), FINISH_DELAY_MS);
      }
    },
    [level, makeRecord, onComplete],
  );

  const complete = goalsDone >= level.goals.length;
  const newKeys = new Set(level.newCommands.map((c) => c.keys));

  return (
    <main className="game" data-testid="game">
      <header className="game-header">
        <button type="button" className="btn btn-quiet" onClick={onExit}>
          ← {t.levels}
        </button>
        <h1 className="game-title">
          <span className="dim">{levelNumber}.</span> {loc(level.title)}
        </h1>
        <button type="button" className="btn" onClick={onRestart} data-testid="restart">
          {t.restart}
        </button>
      </header>

      <section className="panel mission" aria-labelledby="mission-h">
        <h2 id="mission-h" className="panel-title">
          {t.mission}
        </h2>
        {level.intro.map((line, i) => (
          <p key={i}>{loc(line)}</p>
        ))}
        {level.newCommands.length > 0 && (
          <ul className="new-commands">
            {level.newCommands.map((c) => (
              <li key={c.keys}>
                <kbd>{c.keys}</kbd> {loc(c.description)}
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="editor-wrap">
        <VimEditor
          text={level.text}
          start={level.start}
          goals={level.goals}
          filterKey={filterKey}
          onGoalsDone={onGoalsDone}
          onModeChange={setMode}
          onFocusChange={setFocused}
          onMouse={() => setHint(t.mouse)}
          onComposition={() => setHint(t.ime)}
        />
        {!focused && !complete && (
          <div className="focus-overlay" aria-live="polite">
            {t.focusLost}
          </div>
        )}
      </div>

      <div className="status-bar" role="status">
        <span className="mode" data-testid="mode">
          -- {mode.toUpperCase()} --
        </span>
        <span data-testid="goal-progress">{complete ? t.done : t.goalProgress(goalsDone, level.goals.length)}</span>
        <span>
          {t.keys}: <strong data-testid="key-count">{keys.length}</strong>
          <span className="dim"> · {t.stars3(level.recommended.keys.length)}</span>
        </span>
      </div>

      <p className="hint" data-testid="hint" aria-live="polite">
        {hint ? (
          <>
            ⓘ <CodeText text={hint} />
          </>
        ) : (
          ' '
        )}
      </p>

      <section className="panel" aria-labelledby="log-h">
        <h2 id="log-h" className="panel-title">
          {t.keyLog}
        </h2>
        {keys.length === 0 ? (
          <p className="dim">{t.keyLogEmpty}</p>
        ) : (
          <KeyChips keys={keys.map((k) => k.key)} testId="key-log" />
        )}
        <p className="allowed">
          <span className="dim">{t.allowed}:</span>{' '}
          {level.allowed.map((a) => (
            <kbd key={a} className={newKeys.has(a) ? 'kbd-new' : undefined}>
              {a}
              {newKeys.has(a) && <span className="sr-only"> ({t.newLabel})</span>}
            </kbd>
          ))}
        </p>
      </section>
    </main>
  );
}
