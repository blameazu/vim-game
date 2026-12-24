import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { EditLevel, Key, KeyStroke, Level, PlayRecord, Pos } from '../core/types';
import { CommandGate, exName, splitCommands } from '../core/commands';
import { isTouchOnly, needsKeyboard } from '../core/device';
import { classifyKeyEvent, IS_MAC } from '../core/keys';
import { keysForStars, starsFor } from '../core/scoring';
import { copied, textEquals } from '../core/goals';
import { INSERT_KEYS, adviseForeign, adviseLeaving, adviseRefused, movesCaret, notFound, startersOf, startsLeaving, typedPast, type AdviceContext, type Needs, type TypedPast } from '../core/keyAdvice';
import { lineDiff } from '../core/diff';
import { ghostAt, type Ghost } from '../core/ghost';
import { nextStreak, recommendedLegs } from '../core/feel';
import { VimEditor, type KeyDecision } from '../editor/VimEditor';
import type { Engine, EngineMode } from '../editor/engine';
import type { WayOn } from '../core/wayOn';
import { loc, strings } from '../i18n';
import { chapterOf } from './chapterOf';
import { pageStrings } from '../i18n/pages';
import { useIdle } from './useIdle';
import { KeyChips } from './KeyChips';
import { commandText } from './commandText';
import { CodeText } from './CodeText';
import { Monk } from './Monk';
import { Emblem } from './Emblem';
import { ReportProblem } from './ReportProblem';
import { sfx } from './sound';
import { followRun } from './stillTyping';
import { refused } from '../editor/effects';
import type { Belt } from '../core/growth';

const t = strings.game;
const ta = pageStrings.advice;

export interface GameScreenProps {
  level: Level;
  /** One line above the mission: what the command of this review does, where the level does not say it. */
  reminder?: string;
  /** Shown before the title: the level number, or the mode ("Daily"). */
  levelLabel: string;
  onComplete: (record: PlayRecord) => void;
  /** Called when an attempt with at least one key ends without the result screen: unfinished, or left just after the finish. */
  onAbandon: (record: PlayRecord) => void;
  onRestart: () => void;
  onExit: () => void;
  /** Rendered under the key log (the cheat sheet). */
  sidePanel?: React.ReactNode;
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

/** A player who presses nothing for this long may not know how to begin: say that there is a hint. */
const IDLE_MS = 40_000;

/** After this many keys without a hint, mention that hints exist. */
export const stuckAfter = (recommended: number) => Math.max(recommended * 3, recommended + 15);

/** Edit levels: how many lines are right, then what is left to do once all are. */
function editStatus(level: EditLevel, lines: readonly string[], mode: EngineMode): string {
  if (textEquals(lines, level.target)) return level.requireWq ? t.nowWq : level.copyTarget !== undefined && mode === 'normal' ? t.nowCopy : t.nowEsc;
  // "0 of 1 line right" tells a beginner nothing.
  if (level.target.length === 1 && lines.length === 1) return mode === 'insert' ? t.typing : t.notYet;
  return t.linesRight(level.target.filter((line, i) => lines[i] === line).length, Math.max(lines.length, level.target.length));
}

/** `:` commands that are typed to change text: :s, :%s, :g and :v. */
const CHANGES_LINES = /^[%'<>,\d.$]*(s|g!?|v)\//;

/** Commands that can take a wrong letter out again. The first level has none of them. */
const REPAIRS = /^(u|x|X|s|S|r|dd?|cc?|C|D|~|:.*)$/;
/** Two written hints, then the keys from where the player is. */
const LAST_HINT = 3;
/** The level whose hints stay open over a restart, because the last one said to start over. */
let keepHints: string | null = null;

/** How soon the rest of `:wq` has to follow a refused `:` to belong to it. */
const LEAVING_MS = 1200;

/** From this many lines on, the target text stands beside the editor instead of above it, if both fit. */
const BESIDE_LINES = 5;
const BESIDE_CHARS = 30;
/** From this many lines on, they stand closer together, so the mission is still on screen. */
const TALL_LINES = 14;
const fitsBeside = (l: Level): boolean =>
  l.kind === 'edit' && !l.practice && Math.max(l.text.length, l.target.length) >= BESIDE_LINES && [...l.text, ...l.target].every((line) => line.length <= BESIDE_CHARS);

/** What to say when Vim took a key and nothing happened: it only beeps, which a page cannot show. */
function silentKey(key: Key, waiting: string, mode: EngineMode, search: string | null, lines: readonly string[], at: Pos, engine: Engine, needs: Needs | null, allowed: readonly string[]): string | null {
  if (engine.mode() !== 'normal' && mode === 'normal') return null;
  const now = engine.cursor();
  if (!textEquals(engine.lines(), lines) || now.line !== at.line || now.ch !== at.ch) return null;
  if (mode === 'prompt') {
    // Only plain text: a pattern can match without standing in the text as it is typed.
    return key === '<CR>' && search && /^[\w ]+$/.test(search) && !lines.some((l) => l.toLowerCase().includes(search.toLowerCase())) ? ta.searchNotFound(search) : null;
  }
  if (mode === 'insert' || mode === 'confirm') return null;
  if (!waiting && mode === 'normal' && key === 'u') return ta.nothingToUndo;
  if (!waiting && key === '<C-r>') return ta.nothingToRedo;
  if (needs) return ta.needsFirst(needs, startersOf(needs, allowed));
  const find = /[fFtT]$/.exec(waiting)?.[0];
  const missing = find && key !== '<Esc>' && notFound(find, key, lines[at.line]!, at.ch);
  return missing ? ta.notFound(missing) : null;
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

export function GameScreen({ level, reminder, levelLabel, onComplete, onAbandon, onRestart, onExit, sidePanel, ghost = null, ghostOn = false, onGhost, onAnotherText, monk }: GameScreenProps) {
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
  /** Opens the result now; set while the finish is being shown. */
  const finishNow = useRef<(() => void) | null>(null);
  /** The finish that is waiting for the result screen (see FINISH_DELAY_MS). */
  const finishing = useRef<{ timer: number; record: PlayRecord } | null>(null);
  /** The key refused just before, and the text typed after a refused `:` (see startsLeaving). */
  const refusedBefore = useRef<string | null>(null);
  const leaving = useRef<{ text: string; at: number } | null>(null);
  /** The lines as last seen, and the right line that is being typed on (see typedPast). */
  const linesRef = useRef<readonly string[]>(level.text);
  const past = useRef<TypedPast | null>(null);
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
        stars: starsFor(completed, total, level.recommended.keys.length, hintsRef.current),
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
    sfx.clear(record.stars);
    const open = () => {
      if (finishing.current?.record !== record) return;
      window.clearTimeout(finishing.current.timer);
      finishing.current = null;
      onComplete(record);
    };
    finishing.current = { timer: window.setTimeout(open, FINISH_DELAY_MS), record };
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
      const c = classifyKeyEvent(e);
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
      const foreign = () => {
        const advice = adviseForeign(e, c, ctx);
        return advice && ta.key(advice);
      };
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
        case 'ime':
          return block(needsKeyboard() ? t.screenKeys : isTouchOnly() ? t.imeTouch : t.ime);
        case 'arrow':
          if (level.chapter === 0 && m === 'normal') return block(t.noMoving);
          return block(foreign() ?? t.noMoving);
        case 'modified':
          // Leave browser shortcuts alone, except those that move the cursor; just keep them away from Vim.
          return block(foreign() ?? t.modified, movesCaret(e, IS_MAC));
        case 'other':
          // The way out of the editor without a mouse: the browser moves the focus.
          if (c.name === 'Tab') return e.shiftKey ? block(null, false) : block(t.tabKey);
          if (/^F\d+$/.test(c.name)) return block(null, false);
          return block(c.name === 'Dead' ? t.deadKey : (foreign() ?? t.blockedOther(c.name)));
        case 'ctrl':
        case 'key': {
          // Where no Ctrl command is taught, the browser keeps its shortcuts (Ctrl-R reloads).
          if (c.kind === 'ctrl' && !usesCtrl) return block(foreign() ?? t.modified, movesCaret(e, IS_MAC));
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
            const advice = r.reason === 'exNotAllowed' ? adviseLeaving(r.command.slice(1), ctx, true) : adviseRefused({ key: c.key, result: r, gate, waiting: waitingBefore, caps, before }, ctx);
            // The most common first mistake: typing text in Normal mode. Say how to start typing.
            const insert = INSERT_KEYS.find((k) => level.allowed.includes(k));
            if (!advice && level.kind === 'edit' && m === 'normal' && engine.idle() && insert && /^[A-Za-z0-9]$/.test(c.key) && (r.reason === 'notAllowed' || r.reason === 'unknown'))
              return block(t.typeInNormal(c.key, insert));
            if (c.key === '<BS>' && m === 'normal' && level.kind === 'edit' && engine.idle()) {
              if (level.allowed.includes('x')) return block(t.backspaceX);
              if (insert) return block(t.backspaceInsert(insert));
            }
            // A small i in a block waits for a text object like iw, so the text that follows is refused.
            if (m === 'visual block' && waitingBefore === 'i' && level.allowed.includes('I')) return block(t.blockInsert);
            if (r.reason === 'notAllowed' && r.command === ':' && m === 'normal' && level.allowed.some((a) => a.startsWith(":'<,'>"))) return block(t.selectFirst);
            if (advice) return block(ta.key(advice));
            if (r.reason === 'exNotAllowed' && level.allowed.includes(exName(`'<,'>${r.command.slice(1)}`))) return block(t.selectFirst);
            if (r.reason === 'exNotAllowed' && r.command.startsWith(":'<,'>%")) return block(t.noPercent);
            if (r.reason === 'notAllowed') return block(t.blocked(r.command, allowedText));
            if (r.reason === 'exNotAllowed') return block(t.exBlocked(r.command, level.allowed.filter((a) => a.startsWith(':'))));
            if (r.reason === 'insertKey') return block(t.insertKey);
            if (r.reason === 'confirmKey') return block(t.confirmKey);
            return block(t.unknown(c.key));
          }
          refusedBefore.current = null;
          // The text is reported a moment later, so two quick keys can arrive as one report: look before each key.
          watchTyping(engine.lines(), m);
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
          if (recording && waitingBefore === '@' && m === 'normal' && (c.key === recording || c.key === '@')) setHint(t.stillRecording(recording));
          const linesBefore = engine.lines();
          const at = engine.cursor();
          const needs = m === 'prompt' ? null : engine.missing(waitingBefore + c.key);
          const replacing = c.key === '<CR>' && prompt?.kind === ':' && CHANGES_LINES.test(prompt.text) ? linesBefore : null;
          window.setTimeout(() => {
            setMode(engine.mode());
            const silent = !finished.current && silentKey(c.key, waitingBefore, m, prompt?.kind === '/' ? prompt.text : null, linesBefore, at, engine, needs, level.allowed);
            if (silent) setHint(silent);
            // Pressed, but it did nothing: no praise for a first use.
            if (silent && needs) setFirstUse(null);
            if (m === 'insert' && c.key === '<Esc>' && level.kind === 'edit' && !level.practice && !level.allowed.some((a) => REPAIRS.test(a)) && !textEquals(engine.lines(), level.target)) setHint(ta.cannotDelete);
            if (replacing && engine.mode() === 'normal' && textEquals(engine.lines(), replacing)) setHint(t.nothingChanged);
            const now = engine.clipboard();
            if (now === clipboardRef.current) return;
            // Copying changes no text, so nothing else reports it.
            clipboardRef.current = now;
            setClipboard(now);
            onStateRef.current(engine.lines(), engine.mode());
          });
          return 'pass';
        }
      }
    },
    [gate, level, usesCtrl, onRestart, showHint, allowedText, watchTyping],
  );

  const onGoalsDone = useCallback(
    (done: number) => {
      setGoalsDone(done);
      const n = nextStreak(streakRef.current, keysRef.current.length - legStart.current, legs[done - 1] ?? 0);
      legStart.current = keysRef.current.length;
      streakRef.current = n;
      setStreak(n);
      if (done >= goalTotal) finish();
      else sfx.hit(Math.max(0, n - 1));
      return n > 1 ? `×${n}` : undefined;
    },
    [goalTotal, finish, legs],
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

  const complete = goalsDone >= goalTotal;
  const idle = useIdle(IDLE_MS, `${keys.length} ${hintsShown}`);
  // The stars this try still earns, and the key count that keeps them.
  const starsNow = starsFor(true, keys.length, level.recommended.keys.length, hintsShown);
  // What the text above already explains is not listed a second time.
  const said = level.intro.map((line) => line.en).join(' ');
  const unsaid = level.newCommands.filter((c) => !said.includes(`\`${c.keys}\``));
  const newKeys = new Set(level.newCommands.flatMap((c) => c.keys.split(' ')));

  return (
    <main className="game" data-testid="game" data-level={level.id} data-mode={mode}>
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

      <section className="panel mission" aria-labelledby="mission-h">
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
            <p className="dim small">{t.hintCap}{hintsShown < LAST_HINT ? '' : ` ${t.hintAgain}`}</p>
          </div>
        )}
      </section>

      <div className={fitsBeside(level) ? 'work work-beside' : level.text.length >= TALL_LINES && !level.scroll ? 'work work-tall' : 'work'}>
      {level.kind === 'edit' && !practice && (
        <section className="panel target" aria-labelledby="target-h" data-testid="target">
          <h2 id="target-h" className="panel-title">
            {t.target}
            {level.requireWq && <span className="dim"> · {t.thenWq}</span>}
            {level.copyTarget !== undefined && <span className="dim"> · {t.thenCopy}</span>}
            {/* In the title, not a line of its own: the editor below must not move when it goes. */}
            {lines.length > level.target.length && <span className="target-extra"> · ✗ {t.extraLines(lines.length - level.target.length)}</span>}
          </h2>
          <pre className="target-text">
            {level.target.map((line, i) => {
              const d = lineDiff(lines[i], line);
              return (
                <div key={i} className={d ? 'target-line target-line-diff' : 'target-line'}>
                  <span className="target-mark" aria-label={d ? t.lineDiffers : t.lineMatches}>
                    {d ? '✗' : '✓'}
                  </span>
                  {d ? (
                    <>
                      {line.slice(0, d.from)}
                      <mark>{line.slice(d.from, d.to) || ' '}</mark>
                      {line.slice(d.to)}
                    </>
                  ) : (
                    line || ' '
                  )}
                </div>
              );
            })}
          </pre>
        </section>
      )}

      <div className={complete ? 'editor-wrap editor-cleared' : 'editor-wrap'}>
        <VimEditor
          level={level}
          filterKey={filterKey}
          onGoalsDone={onGoalsDone}
          onLinesFixed={(fixed) => sfx.hit(fixed[fixed.length - 1]!)}
          onLaterGoal={(goal) => setHint(t.laterGoal(goal, goalsDone + 1))}
          onState={onState}
          onWq={onWq}
          onFocusChange={setFocused}
          onMouse={() => setHint(t.mouse)}
          onComposition={() => setHint(needsKeyboard() ? t.screenKeys : isTouchOnly() ? t.imeTouch : t.ime)}
          ghost={ghost && ghostOn ? ghostAt(ghost, keys.length) : null}
        />
        {!focused && !complete && (
          <div className="focus-overlay" aria-live="polite">
            {t.focusLost}
          </div>
        )}
      </div>
      </div>

      {/* Stays in view under a long text: the mode, the keys used and what just went wrong. */}
      <div className="dock">
      {!practice && <KeyBudget used={keys.length} recommended={level.recommended.keys.length} stars={starsNow} />}
      <div className="status-row">
      {monk && (
        // The monk follows the Vim mode: palms together in Normal, brush up in Insert, a cheer on the finish.
        <span className="companion" data-testid="companion">
          <Monk pose={complete ? 'cheer' : mode === 'insert' ? 'insert' : 'normal'} gi={monk.gi} belt={monk.belt} scale={3} label={monk.label} />
        </span>
      )}
      <div className="status-bar" role="status">
        <span className="mode-group">
          <span className="mode" data-testid="mode">
            {mode === 'prompt' ? '-- COMMAND --' : `-- ${mode.toUpperCase()} --`}
          </span>
          {waiting && (
            <span className="waiting" title={t.waiting} data-testid="waiting">
              {' '}
              {waiting}…
            </span>
          )}
        </span>
        <span data-testid="goal-progress">
          {practice ? strings.sandbox.status : complete ? t.done : level.kind === 'move' ? t.goalProgress(goalsDone, goalTotal) + (level.scroll ? ` · ${t.onLine(level.goals[goalsDone]!.line + 1)}` : '') : editStatus(level, lines, mode)}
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
          {t.keys}{strings.colon}<strong data-testid="key-count">{keys.length}</strong>
          {!practice && (
            <span className="dim" data-testid="stars-now" data-stars={starsNow}>
              {' '}
              · {starsNow >= 2 ? t.starsNow(starsNow, keysForStars(starsNow as 2 | 3, level.recommended.keys.length)) : t.oneStar}
            </span>
          )}
          {ghost && ghostOn && (
            <span className="dim ghost-label" data-testid="ghost-keys">
              {' '}
              · {t.ghostKeys(ghost.keys.length)}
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

      {/* Under the editor: a line that appears above it would move the text while the player types. */}
      {!practice && !complete && ((idle && hintsShown < LAST_HINT) || (hintsShown === 0 && keys.length >= stuckAfter(level.recommended.keys.length))) && (
        <p className="dim small" role="status" data-testid="stuck">
          {t.stuck}
        </p>
      )}

      <section className="panel" aria-labelledby="log-h">
        <h2 id="log-h" className="panel-title">
          {t.keyLog}
        </h2>
        {keys.length === 0 ? (
          <p className="dim">{t.keyLogEmpty}</p>
        ) : (
          <KeyChips keys={keys.map((k) => k.key)} testId="key-log" live />
        )}
        <p className="allowed">
          <span className="dim">{t.allowed}{strings.colon.trim()}</span>{' '}
          {level.allowed.map((a) => (
            <kbd key={a} className={newKeys.has(a) ? 'kbd-new' : undefined} title={commandText(a) || undefined}>
              {a === 'count' ? '1-9' : a}
              {newKeys.has(a) && <span className="visually-hidden"> ({t.newLabel})</span>}
            </kbd>
          ))}
        </p>
      </section>
      {sidePanel}
      <ReportProblem level={level} keys={keys.map((k) => k.key)} shown={hint} />
    </main>
  );
}
