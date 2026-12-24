import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { paceOf, type Answer } from '../core/answer';
import { CommandGate, splitCommands } from '../core/commands';
import { needsKeyboard } from '../core/device';
import { nextStreak, recommendedLegs } from '../core/feel';
import { ghostAt, type Ghost } from '../core/ghost';
import { copied, textEquals } from '../core/goals';
import type { Belt } from '../core/growth';
import { INSERT_KEYS, adviseLeaving, otherSelection, startsLeaving, typedPast, type AdviceContext, type TypedPast } from '../core/keyAdvice';
import { classifyInLevel } from '../core/keys';
import { parOf, starsFor } from '../core/scoring';
import type { KeyStroke, Level, PlayRecord } from '../core/types';
import { VimEditor, type KeyDecision } from '../editor/VimEditor';
import { refused } from '../editor/effects';
import type { Engine, EngineMode } from '../editor/engine';
import type { WayOn } from '../core/wayOn';
import { loc, strings } from '../i18n';
import { pageStrings } from '../i18n/pages';
import { Emblem } from './Emblem';
import { ReportProblem } from './ReportProblem';
import { Target } from './Target';
import { chapterOf } from './chapterOf';
import { Dock } from './game/Dock';
import { KeyLog } from './game/KeyLog';
import { Mission } from './game/Mission';
import { isLowWindow, isTinyWindow, workClass } from './game/layout';
import { refusedKey } from './game/refusedKey';
import { afterKey, beforeKey } from './game/silentKey';
import { sfx } from './sound';
import { followRun } from './stillTyping';
import { mouseKeys, strangeKey, unseenKey } from './strangeKey';
import { useIdle } from './useIdle';

const t = pageStrings.game;
const ta = pageStrings.advice;

export interface GameScreenProps {
  level: Level;
  /** One line above the mission: what the command of this review does, where the level does not say it. */
  reminder?: string;
  /** Shown before the title: the level number, or the mode ("Daily"). */
  levelLabel: string;
  onComplete: (record: PlayRecord) => void;
  /** What this finish means after the plays before it, for how the game answers. */
  answerTo?: (record: PlayRecord) => Answer;
  /** Called when an attempt with at least one key ends without the result screen: unfinished, or left just after the finish. */
  onAbandon: (record: PlayRecord) => void;
  /** Never finished, and the last tries all ended without a finish: offer help from the start. */
  struggling?: boolean;
  onRestart: () => void;
  onExit: () => void;
  /** Rendered under the key log (the cheat sheet). */
  sidePanel?: React.ReactNode;
  /** The new command acted out, beside the mission. Told when the player has begun. */
  demo?: (playing: boolean) => React.ReactNode;
  /** The best finish of this level, when it has one (movement levels). */
  ghost?: Ghost | null;
  ghostOn?: boolean;
  onGhost?: (on: boolean) => void;
  /** Free practice only: swap in another sample text. */
  onAnotherText?: () => void;
  /** The player's monk beside the status bar; left out in pure terminal mode. */
  monk?: { gi: string; belt: Belt; label: string };
}

/** Buttons next to the editor must not take focus away from it. */
const keepFocus = (e: React.MouseEvent) => e.preventDefault();

/** Delay before the result screen, so the player sees the last move land. */
const FINISH_DELAY_MS = 600;
/** The same finish again: seen before, so it passes sooner. */
const AGAIN_DELAY_MS = 350;

/** A player who presses nothing for this long may not know how to begin: say that there is a hint. */
const IDLE_MS = 40_000;

/** After this many keys without a hint, mention that hints exist. */
export const stuckAfter = (recommended: number) => Math.max(recommended * 3, recommended + 15);

/** Two written hints, then the keys from where the player is. */
const LAST_HINT = 3;
/** The level whose hints stay open over a restart, because the last one said to start over. */
let keepHints: string | null = null;

/** How soon the rest of `:wq` has to follow a refused `:` to belong to it. */
const LEAVING_MS = 1200;

export function GameScreen({ level, reminder, levelLabel, onComplete, answerTo, onAbandon, struggling = false, onRestart, onExit, sidePanel, demo, ghost = null, ghostOn = false, onGhost, onAnotherText, monk }: GameScreenProps) {
  // Free practice: no goal, hints, stars or records.
  const practice = level.kind === 'edit' && !!level.practice;
  const [keys, setKeys] = useState<KeyStroke[]>([]);
  const [goalsDone, setGoalsDone] = useState(0);
  const [mode, setMode] = useState<EngineMode>('normal');
  const [lines, setLines] = useState<string[]>(level.text);
  /** The game's clipboard, in levels that use it. */
  const [clipboard, setClipboard] = useState(level.kind === 'edit' ? level.clipboard : undefined);
  const clipboardRef = useRef(clipboard);
  const onStateRef = useRef<(lines: string[], mode: EngineMode) => void>(() => {});
  const [hint, setHint] = useState<string | null>(null);
  // Counts blocked keys, so the same message moves again when it is the answer to a new key.
  const [bump, setBump] = useState(0);
  // The start of a command Vim is waiting to finish, like `d`.
  const [waiting, setWaiting] = useState('');
  // Targets reached in a row without a wasted key, and the key count at the last target.
  const [streak, setStreak] = useState(0);
  const streakRef = useRef(0);
  const legStart = useRef(0);
  const legs = useMemo(() => (level.kind === 'move' ? recommendedLegs(level) : []), [level]);
  // Stage 14: the first time this try uses a command the level teaches, say what it did.
  const [firstUse, setFirstUse] = useState<{ text: string; typing: boolean } | null>(null);
  const usedNew = useRef(new Set<string>());
  // After "start over, then press these keys", the hints stay open.
  const [kept] = useState(() => keepHints === level.id);
  const [hintsShown, setHintsShown] = useState(kept ? LAST_HINT : 0);
  const [way, setWay] = useState<WayOn | null>(kept ? { restart: false, keys: level.recommended.keys } : null);
  const [focused, setFocused] = useState(true);

  const usesCtrl = useMemo(() => level.allowed.some((a) => a.startsWith('<C-')), [level]);
  const gate = useMemo(() => new CommandGate(level.allowed), [level]);
  const startedAt = useRef({ wall: new Date().toISOString(), perf: performance.now() });
  const keysRef = useRef<KeyStroke[]>([]);
  const hintsRef = useRef(kept ? LAST_HINT : 0);
  useEffect(() => {
    keepHints = null;
  }, []);
  const finished = useRef(false);
  const answerRef = useRef(answerTo);
  answerRef.current = answerTo;
  const [answer, setAnswer] = useState<Answer | undefined>();
  /** Opens the result now; set while the finish is being shown. */
  const finishNow = useRef<(() => void) | null>(null);
  /** The finish that is waiting for the result screen (see FINISH_DELAY_MS). */
  const finishing = useRef<{ timer: number; record: PlayRecord } | null>(null);
  /** The key refused just before, and the text typed after a refused `:` (see startsLeaving). */
  const refusedBefore = useRef<string | null>(null);
  const leaving = useRef<{ text: string; at: number } | null>(null);
  /** A recording was ended in this try, so a q that begins another one may have been meant to end it. */
  const recordedOnce = useRef(false);
  /** What to say about a selection of the wrong kind; said again when it is pasted. */
  const wrongSelection = useRef<string | null>(null);
  /** The lines as last seen, and the right line that is being typed on (see typedPast). */
  const linesRef = useRef<readonly string[]>(level.text);
  const past = useRef<TypedPast | null>(null);
  /** The text before the typing that is going on (see ledAway). */
  const typedFrom = useRef<readonly string[]>(level.text);
  const watchTyping = useCallback(
    (now: readonly string[], m: EngineMode) => {
      if (level.kind === 'edit' && !level.practice) {
        past.current = m === 'insert' && keysRef.current.at(-1)?.key !== '<CR>' ? typedPast(past.current, linesRef.current, now, level.target) : null;
      }
      linesRef.current = now;
    },
    [level],
  );
  const goalTotal = level.kind === 'move' ? level.goals.length : 1;

  const makeRecord = useCallback(
    (completed: boolean): PlayRecord => {
      const total = keysRef.current.length;
      return {
        levelId: level.id,
        levelVersion: level.version,
        startedAt: startedAt.current.wall,
        keys: keysRef.current,
        totalKeys: total,
        stars: starsFor(completed, total, parOf(level), hintsRef.current),
        completed,
        hintsUsed: hintsRef.current,
      };
    },
    [level],
  );

  const finish = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    followRun();
    setGoalsDone(goalTotal);
    const record = makeRecord(true);
    const how = answerRef.current?.(record);
    setAnswer(how);
    sfx.clear(record.stars, { pace: paceOf(record), ...how });
    const open = () => {
      if (finishing.current?.record !== record) return;
      window.clearTimeout(finishing.current.timer);
      finishing.current = null;
      onComplete(record);
    };
    finishing.current = { timer: window.setTimeout(open, how?.again ? AGAIN_DELAY_MS : FINISH_DELAY_MS), record };
    finishNow.current = open;
  }, [goalTotal, makeRecord, onComplete]);

  // Save unfinished attempts when leaving or restarting. A finish left before the result screen
  // is saved too, and that screen no longer opens over the page the player went to.
  const abandonRef = useRef(onAbandon);
  abandonRef.current = onAbandon;
  useEffect(
    () => () => {
      if (finishing.current) {
        window.clearTimeout(finishing.current.timer);
        abandonRef.current(finishing.current.record);
        finishing.current = null;
      } else if (!finished.current && (keysRef.current.length > 0 || hintsRef.current > 1) && !(level.kind === 'edit' && level.practice)) abandonRef.current(makeRecord(false));
    },
    [makeRecord, level],
  );

  const showHint = useCallback(() => {
    if (finished.current || (level.kind === 'edit' && level.practice)) return;
    const n = Math.min(LAST_HINT, hintsRef.current + 1);
    hintsRef.current = n;
    setHintsShown(n);
    // The last hint counts from where the player is, so pressing F4 again works it out again.
    if (n === LAST_HINT) {
      const played = keysRef.current;
      void import('./lastHint').then(
        (m) => {
          if (finished.current || keysRef.current !== played) return;
          const way = m.lastHint(level, played.map((s) => s.key));
          keepHints = way.restart ? level.id : null;
          setWay(way);
        },
        () => setHint(t.hintFailed),
      );
    }
  }, [level]);

  // F2 restarts and F4 shows a hint even when the editor does not have focus. Holding the key does it once.
  // Listens as soon as the screen is drawn (layout effect): an ordinary effect runs later and loses a quick key.
  useLayoutEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'F2') {
        e.preventDefault();
        if (!e.repeat) onRestart();
      } else if (e.key === 'F4') {
        e.preventDefault();
        if (!e.repeat) showHint();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onRestart, showHint]);

  const allowedText = useMemo(() => (level.allowed.length > 12 ? [t.seeAllowed] : level.allowed), [level]);

  const filterKey = useCallback(
    (e: KeyboardEvent, engine: Engine): KeyDecision => {
      const c = classifyInLevel(e, level.allowed, engine.mode());
      const block = (message: string | null, preventDefault = true): KeyDecision => {
        if (preventDefault) e.preventDefault();
        if (message) {
          setHint(message);
          setBump((n) => n + 1);
          sfx.blocked();
          refused(e.target);
        }
        return 'block';
      };
      const m = engine.mode();
      const ctx: AdviceContext = { level, mode: m, chapterOf };
      const strange = strangeKey(e, c, ctx, { usesCtrl, plainArrows: level.chapter === 0 });
      if (strange) return block(strange.message, strange.preventDefault);
      switch (c.kind) {
        case 'ignore':
          return 'pass';
        case 'restart':
          e.preventDefault();
          if (!e.repeat) onRestart();
          return 'block';
        case 'hint':
          e.preventDefault();
          if (!e.repeat) showHint();
          return 'block';
        case 'ctrl':
        case 'key': {
          if (finished.current) {
            // Enter skips the short pause before the result.
            if (c.key === '<CR>' && !e.repeat) finishNow.current?.();
            return block(null);
          }
          const prompt = m === 'prompt' ? engine.prompt() ?? undefined : undefined;
          const waitingBefore = gate.waiting;
          const caps = e.getModifierState('CapsLock');
          // The rest of a :wq whose : was refused: real Vim would not take these letters as commands.
          const left = leaving.current;
          leaving.current = null;
          if (left && m === 'normal' && performance.now() - left.at < LEAVING_MS) {
            const text = c.key === '<CR>' ? left.text : left.text + c.key.toLowerCase();
            if (startsLeaving(text)) {
              if (c.key !== '<CR>') leaving.current = { text, at: performance.now() };
              const advice = adviseLeaving(text, ctx, false);
              return block(advice ? ta.key(advice) : t.blocked(':', allowedText));
            }
          }
          const r = gate.feed(c.key, m, engine.idle(), prompt);
          if (!r.ok) {
            const before = refusedBefore.current;
            refusedBefore.current = c.key;
            if (c.key === ':' && m === 'normal') leaving.current = { text: '', at: performance.now() };
            return block(refusedKey({ key: c.key, result: r, gate, waiting: waitingBefore, caps, before }, ctx, level, engine.idle(), allowedText));
          }
          refusedBefore.current = null;
          // The text is reported a moment later, so two quick keys can arrive as one report: look before each key.
          watchTyping(engine.lines(), m);
          if (m !== 'insert') typedFrom.current = engine.lines();
          const commanding = m !== 'insert' && m !== 'prompt' && m !== 'confirm';
          if (commanding) engine.beforeNormalKey(c.key);
          const stroke = { key: c.key, t: Math.round(performance.now() - startedAt.current.perf) };
          keysRef.current = [...keysRef.current, stroke];
          setKeys(keysRef.current);
          setWaiting(gate.waiting);
          // Capital letters that do work are other commands than the player means.
          setHint(caps && commanding && /^[A-Z]$/.test(c.key) && !/[fFtTr]$/.test(waitingBefore) ? ta.capsOn : null);
          if (level.newCommands.length > 0) {
            const parts = new Set(splitCommands(keysRef.current.map((s) => s.key)).flatMap((u) => u.parts));
            const fresh = level.newCommands.find((nc) => !usedNew.current.has(nc.keys) && parts.has(nc.keys === '1-9' ? 'count' : nc.keys));
            if (fresh) {
              usedNew.current.add(fresh.keys);
              setFirstUse({ text: t.firstUse(fresh.keys, loc(fresh.description)), typing: INSERT_KEYS.includes(fresh.keys) });
            }
          }
          // Let Vim handle the key, then refresh the mode (the : and / prompt opens without an update).
          const recording = engine.recording();
          // @a while a is being recorded plays nothing new: the q that ends the recording was forgotten.
          if (recording && /^\d*@$/.test(waitingBefore) && m === 'normal' && (c.key === recording || c.key === '@')) setHint(t.stillRecording(recording));
          if (recording && c.key === 'q' && !waitingBefore && m !== 'insert' && m !== 'prompt') recordedOnce.current = true;
          else if (!recording && waitingBefore === 'q' && recordedOnce.current && /^[b-z]$/.test(c.key)) setHint(t.recordingAgain(c.key));
          if (m === 'normal' && c.key === 'u' && !waitingBefore) {
            // The change that was praised is gone.
            setFirstUse(null);
            wrongSelection.current = null;
          }
          if (m !== 'insert' && m !== 'prompt' && m !== 'confirm' && m !== 'normal' && !waitingBefore) {
            const wanted = practice ? null : otherSelection(c.key, m, level.recommended.keys);
            if (wanted || /^[dcyxs]$/.test(c.key)) wrongSelection.current = wanted && t.otherSelection(m.toUpperCase(), wanted);
            if (wanted) setHint(wrongSelection.current);
          } else if (m === 'normal' && /^p$/i.test(c.key) && !waitingBefore && wrongSelection.current) setHint(wrongSelection.current);
          const sent = beforeKey(engine, c.key, waitingBefore, m, prompt);
          window.setTimeout(() => {
            setMode(engine.mode());
            const { message, lacks } = afterKey(sent, engine, level, finished.current, typedFrom.current);
            if (message) setHint(message);
            // Pressed, but it did nothing: no praise for a first use.
            if (lacks) setFirstUse(null);
            const now = engine.clipboard();
            if (now === clipboardRef.current) return;
            // Copying changes no text, so nothing else reports it.
            clipboardRef.current = now;
            setClipboard(now);
            onStateRef.current(engine.lines(), engine.mode());
          });
          return 'pass';
        }
        default: // strangeKey has taken the others
          return 'block';
      }
    },
    [gate, level, practice, usesCtrl, onRestart, showHint, allowedText, watchTyping],
  );

  const onGoalsDone = useCallback(
    (done: number) => {
      setGoalsDone(done);
      const n = nextStreak(streakRef.current, keysRef.current.length - legStart.current, legs[done - 1] ?? 0);
      legStart.current = keysRef.current.length;
      streakRef.current = n;
      setStreak(n);
      const label = n > 1 ? { label: `×${n}` } : {};
      if (done >= goalTotal) {
        finish();
        return starsFor(true, keysRef.current.length, level.recommended.keys.length, hintsRef.current) === 3 ? { ...label, size: 'big' as const } : label;
      }
      if (n > 0) sfx.hit(n - 1);
      else sfx.reached();
      return n > 0 ? label : { size: 'small' as const };
    },
    [goalTotal, finish, legs, level],
  );

  const onState = useCallback(
    (current: string[], m: EngineMode) => {
      watchTyping(current, m);
      if (past.current) setHint(ta.typedPast);
      setLines(current);
      setMode(m);
      if (level.kind === 'edit' && !level.practice && !level.requireWq && m === 'normal' && textEquals(current, level.target) && copied(level, clipboardRef.current)) finish();
    },
    [level, finish, watchTyping],
  );

  onStateRef.current = onState;

  const onWq = useCallback(
    (current: string[]) => {
      if (level.kind !== 'edit' || level.practice) return; // free practice has nothing to finish
      if (textEquals(current, level.target)) finish();
      else setHint(t.wqNotYet);
    },
    [level, finish],
  );

  // Looked at once: nothing changes places while playing.
  const [low] = useState(isLowWindow);
  // The site's own header leaves the screen first when the editor needs the room. Once, before the first key: after
  // that only Vim scrolls. The editor is made in an effect of its own, which runs before this one.
  const screen = useRef<HTMLElement>(null);
  useEffect(() => {
    // On a touch screen the note about keyboards stands above and has to be seen.
    if (window.scrollY > 0 || needsKeyboard()) return;
    const editor = screen.current?.querySelector('.cm-editor')?.getBoundingClientRect().bottom ?? 0;
    const dock = screen.current?.querySelector('.dock')?.getBoundingClientRect().top ?? 0;
    if (editor > dock + 1) window.scrollTo(0, screen.current!.offsetTop);
  }, []);
  // Zoomed in, the mission and the editor do not fit together: the mission is read first, and the first key brings the editor.
  const begun = keys.length > 0;
  useEffect(() => {
    if (!begun || needsKeyboard() || !isTinyWindow()) return;
    const editor = screen.current?.querySelector('.cm-editor');
    const box = editor?.getBoundingClientRect();
    if (editor && box && box.height < window.innerHeight && (box.top < 0 || box.bottom > window.innerHeight)) editor.scrollIntoView({ block: 'center' });
  }, [begun]);
  const complete = goalsDone >= goalTotal;
  const idle = useIdle(IDLE_MS, `${keys.length} ${hintsShown}`);
  // The stars this try still earns, and the key count that keeps them.
  const starsNow = starsFor(true, keys.length, parOf(level), hintsShown);

  return (
    <main ref={screen} className="game" data-testid="game" data-level={level.id} data-mode={mode}>
      <header className="game-header">
        <button type="button" className="btn btn-quiet" onClick={onExit}>
          ← {t.levels}
        </button>
        <h1 className="game-title">
          {monk && <Emblem chapter={level.chapter} />}
          <span className="dim">{levelLabel}</span> {loc(level.title)}
        </h1>
        <span className="header-actions">
          {ghost && onGhost && (
            <button
              type="button"
              className="btn"
              onMouseDown={keepFocus}
              onClick={() => onGhost(!ghostOn)}
              aria-pressed={ghostOn}
              title={t.ghostHelp(ghost.keys.length)}
              data-testid="ghost-toggle"
            >
              {ghostOn ? '◆' : '◇'} {t.ghost}
            </button>
          )}
          {practice ? (
            onAnotherText && (
              <button type="button" className="btn" onMouseDown={keepFocus} onClick={onAnotherText} data-testid="another-text">
                {strings.sandbox.another}
              </button>
            )
          ) : (
            <button type="button" className="btn" onMouseDown={keepFocus} onClick={showHint} data-testid="hint-button">
              {t.hint}
            </button>
          )}
          <button type="button" className="btn" onMouseDown={keepFocus} onClick={onRestart} data-testid="restart">
            {t.restart}
          </button>
        </span>
      </header>

      <Mission level={level} reminder={reminder} clipboard={clipboard} hintsShown={hintsShown} lastHint={LAST_HINT} way={way} demo={demo} playing={keys.length > 0} />

      <div className={workClass(level, low)}>
        {level.kind === 'edit' && !practice && (
          <Target
            id="target"
            target={level.target}
            lines={lines}
            {...(level.scroll ? { from: level.text } : {})}
            note={
              <>
                {level.requireWq && <span className="dim"> · {t.thenWq}</span>}
                {level.copyTarget !== undefined && <span className="dim"> · {t.thenCopy}</span>}
              </>
            }
          />
        )}

        <div className={complete ? 'editor-wrap editor-cleared' : 'editor-wrap'} data-answer={answer?.atLast ? 'at-last' : answer?.again ? 'again' : undefined}>
          <VimEditor
            level={level}
            missionFirst
            filterKey={filterKey}
            onGoalsDone={onGoalsDone}
            onLinesFixed={(fixed) => sfx.hit(fixed[fixed.length - 1]!)}
            onLaterGoal={(goal) => setHint(t.laterGoal(goal, goalsDone + 1))}
            onState={onState}
            onWq={onWq}
            onFocusChange={setFocused}
            onMouse={(m) => setHint(t.mouse(level.chapter === 0 ? null : mouseKeys(level, m)))}
            onComposition={() => setHint(unseenKey())}
            ghost={ghost && ghostOn ? ghostAt(ghost, keys.length) : null}
          />
          {!focused && !complete && (
            <div className="focus-overlay" aria-live="polite">
              {t.focusLost}
            </div>
          )}
        </div>
      </div>

      <Dock
        level={level}
        mode={mode}
        lines={lines}
        keyCount={keys.length}
        goalsDone={goalsDone}
        goalTotal={goalTotal}
        starsNow={starsNow}
        waiting={waiting}
        streak={streak}
        ghostKeys={ghost && ghostOn ? ghost.keys.length : null}
        monk={monk}
        hint={hint}
        bump={bump}
        firstUse={firstUse}
      />

      {/* Under the editor: a line that appears above it would move the text while the player types. */}
      {!practice && !complete && ((idle && hintsShown < LAST_HINT) || (hintsShown === 0 && (struggling || keys.length >= stuckAfter(level.recommended.keys.length)))) && (
        <p className="dim small" role="status" data-testid="stuck">
          {t.stuck}
        </p>
      )}

      <KeyLog level={level} keys={keys.map((k) => k.key)} />
      {sidePanel}
      <ReportProblem level={level} keys={keys.map((k) => k.key)} shown={hint} />
    </main>
  );
}
