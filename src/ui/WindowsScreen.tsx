import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { classifyKeyEvent } from '../core/keys';
import { keysForStars, starsFor } from '../core/scoring';
import type { KeyValueStore } from '../core/storage';
import type { Key } from '../core/types';
import {
  coachWindows, goalMet, layoutText, panes, parseLayout, readWindowKey, runWindow, span, windowKeys,
  type Layout, type WindowCommand, type WindowGoal, type WindowLevel, type WindowState,
} from '../core/windows';
import { WINDOWS_KEY, addWindowPlay, parseWindows, type WindowSave } from '../core/windowsSave';
import { loc, strings } from '../i18n';
import { pageStrings } from '../i18n/pages';
import { WINDOW_FILES, WINDOW_LEVELS } from '../levels/windows';
import { Spoken } from './Spoken';
import { CodeText } from './CodeText';
import { KeyChips } from './KeyChips';
import { Stars } from './Stars';
import { enterLock, leaveLock, lockSupport } from './keyLock';
import { sfx } from './sound';
import '../styles/08-windows.css';

const t = strings.windows;

function readSave(store: KeyValueStore | null): WindowSave {
  try {
    return parseWindows(store?.getItem(WINDOWS_KEY) ?? null);
  } catch {
    return parseWindows(null);
  }
}

/** A window layout, drawn like Vim draws it: a status line with the file name under each window. */
function Windows({ layout, active, goal }: { layout: Layout; active: number; goal?: string | undefined }) {
  if ('file' in layout) {
    const here = layout.id === active;
    const lines = WINDOW_FILES[layout.file] ?? [];
    return (
      <div className={here ? 'win win-active' : 'win'} role="group" aria-label={t.windowLabel(layout.file, here, layout.file === goal)} data-testid={here ? 'win-active' : undefined}>
        <pre className="win-text" aria-hidden="true">
          {lines.map((line, i) => (
            <div key={i}>
              {here && i === 0 ? (
                <>
                  <span className="win-cursor">{line[0]}</span>
                  {line.slice(1)}
                </>
              ) : (
                line || ' '
              )}
            </div>
          ))}
        </pre>
        <div className="win-status" aria-hidden="true">
          <span>
            {here ? '▸ ' : ''}
            {layout.file}
          </span>
          {layout.file === goal && <span className="win-goal">◎ {t.goal}</span>}
        </div>
      </div>
    );
  }
  return (
    <div className={`win-split win-${layout.dir}`}>
      {layout.kids.map((k, i) => (
        <div key={'file' in k ? `p${k.id}` : `s${i}`} className="win-part" style={{ flexGrow: span(k, layout.dir) }}>
          <Windows layout={k} active={active} goal={goal} />
        </div>
      ))}
    </div>
  );
}

/** The goal layout, small. */
function LayoutPicture({ goal }: { goal: string }) {
  const s = useMemo(() => parseLayout(goal), [goal]);
  return (
    <div className="win-picture" role="img" aria-label={t.pictureLabel(panes(s.layout).map((p) => p.file))} data-testid="win-target">
      <Windows layout={s.layout} active={s.active} />
    </div>
  );
}

interface Play {
  state: WindowState;
  goal: number;
  keys: Key[];
  waiting: boolean;
  hints: number;
  note: string;
}
const newPlay = (level: WindowLevel): Play => ({ state: parseLayout(level.start), goal: 0, keys: [], waiting: false, hints: 0, note: '' });

/** One key press in a level. The same object: the key does nothing here. */
function step(level: WindowLevel, p: Play, e: KeyboardEvent): Play {
  const input = readWindowKey(e, p.waiting);
  if (input.kind === 'other') return { ...p, note: p.waiting ? t.needLetter : t.needPrefix };
  if (input.kind === 'prefix') return { ...p, waiting: true, keys: [...p.keys, '<C-w>'], note: '' };
  if (input.kind === 'cancel') return { ...p, waiting: false, keys: [...p.keys, '<Esc>'], note: t.cancelled };
  // Not open in this level: the whole command is taken back and does not count.
  if (!(level.allowed as string[]).includes(input.key)) return { ...p, waiting: false, keys: p.keys.slice(0, -1), note: t.notOpen(`<C-w>${input.key}`) };
  const state = runWindow(p.state, input.key as WindowCommand);
  const goal = state !== p.state && goalMet(state, level.goals[p.goal]!) ? p.goal + 1 : p.goal;
  return { ...p, state, goal, waiting: false, keys: [...p.keys, input.key], note: state === p.state ? t.nothing : '' };
}

const goalFile = (g: WindowGoal | undefined) => (g && 'file' in g ? g.file : undefined);

/** Split windows with the real Ctrl-W (stage 50): optional, in full screen where the browser would close the tab. */
export function WindowsScreen({ store, onExit }: { store: KeyValueStore | null; onExit: () => void }) {
  const support = useMemo(lockSupport, []);
  const [save, setSave] = useState(() => readSave(store));
  const [index, setIndex] = useState<number | null>(null);
  const [play, setPlay] = useState<Play | null>(null);
  const [locked, setLocked] = useState(false);
  const [refused, setRefused] = useState(false);
  const level = index === null ? null : WINDOW_LEVELS[index]!;
  const done = !!level && !!play && play.goal === level.goals.length;
  const ready = support === 'free' || locked;
  const playRef = useRef(play);
  playRef.current = play;

  const start = useCallback((i: number) => {
    // A focused button would take Enter and Space.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    const fresh = newPlay(WINDOW_LEVELS[i]!);
    playRef.current = fresh;
    setIndex(i);
    setPlay(fresh);
    window.scrollTo(0, 0);
  }, []);
  const lock = useCallback(async () => {
    if (support !== 'lock') return true;
    const ok = await enterLock();
    setLocked(ok);
    setRefused(!ok);
    return ok;
  }, [support]);
  const open = async (i: number) => {
    if (await lock()) start(i);
  };
  const close = useCallback(() => {
    leaveLock();
    setIndex(null);
    setPlay(null);
  }, []);

  // Full screen can end at any moment (Esc held down, F11, another window): then Ctrl-W is the browser's again.
  useEffect(() => {
    const onChange = () => {
      if (!document.fullscreenElement) setLocked(false);
    };
    document.addEventListener('fullscreenchange', onChange);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      leaveLock();
    };
  }, []);

  // The safety net: while a level is open the browser asks before the tab closes.
  const inLevel = index !== null;
  useEffect(() => {
    if (!inLevel) return;
    const ask = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      // Older browsers ask only if this is set.
      e.returnValue = true;
    };
    window.addEventListener('beforeunload', ask);
    return () => window.removeEventListener('beforeunload', ask);
  }, [inLevel]);

  const hint = useCallback(() => {
    const p = playRef.current;
    if (!level || !p || p.goal === level.goals.length) return;
    const next = { ...p, hints: Math.min(2, p.hints + 1) };
    playRef.current = next;
    setPlay(next);
  }, [level]);

  // Listens as soon as the screen is drawn (layout effect): an ordinary effect runs later and loses a quick key.
  useLayoutEffect(() => {
    if (index === null || !level || !ready) return;
    const onKey = (e: KeyboardEvent) => {
      const p = playRef.current;
      if (!p) return;
      const kind = classifyKeyEvent(e).kind;
      if (kind === 'ignore' || e.key === 'Tab') return;
      if (kind === 'ime') {
        setPlay((playRef.current = { ...p, note: pageStrings.game.ime }));
        return;
      }
      const finished = p.goal === level.goals.length;
      // F11, F12 and the like stay with the browser.
      if (/^F\d+$/.test(e.key) && e.key !== 'F2' && e.key !== 'F4') return;
      // A button with the focus keeps its own keys, unless a command is on its way.
      if (e.target instanceof HTMLButtonElement && !p.waiting && !e.ctrlKey && (e.key === 'Enter' || e.key === ' ')) return;
      e.preventDefault();
      if (e.repeat) return;
      if (e.key === 'F2') return start(index);
      if (e.key === 'F4') return hint();
      if (finished) {
        if (e.ctrlKey || e.altKey || e.metaKey) return;
        if (e.key === 'Enter') {
          if (index + 1 < WINDOW_LEVELS.length) start(index + 1);
          else close();
        } else if (e.key.toLowerCase() === 'r') start(index);
        else if (e.key.toLowerCase() === 'l') close();
        return;
      }
      if (e.key === 'Escape' && !p.waiting) return;
      const next = step(level, p, e);
      playRef.current = next;
      setPlay(next);
      if (next.keys.length > p.keys.length) sfx.key();
      else sfx.blocked();
      if (next.goal === p.goal) return;
      if (next.goal < level.goals.length) return sfx.hit(next.goal);
      const rec = level.recommended.commands.length * 2;
      sfx.clear(starsFor(true, next.keys.length, rec, next.hints));
      // The newest stored results: another tab may have played too.
      const saved = addWindowPlay(readSave(store), level, next.keys.length, rec, next.hints);
      setSave(saved);
      try {
        store?.setItem(WINDOWS_KEY, JSON.stringify(saved));
      } catch {
        // Blocked storage: the result shows until the page closes.
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [index, level, ready, start, close, hint, store]);

  if (!level || !play || index === null) {
    return (
      <main className="windows" data-testid="windows">
        <header className="game-header">
          <button type="button" className="btn btn-quiet" onClick={onExit} data-testid="windows-exit">
            ← {t.back}
          </button>
          <h1 className="game-title">{t.title}</h1>
        </header>
        <section className="panel">
          {t.about.map((line) => (
            <p key={line}>
              <CodeText text={line} />
            </p>
          ))}
          <p className="dim">{t.optional}</p>
        </section>
        <p className="notice" role="note" data-testid="windows-support" data-support={support}>
          ⌨ <CodeText text={refused ? t.refused : t.support[support]} />
        </p>
        <ol className="rows level-list">
          {WINDOW_LEVELS.map((l, i) => {
            const best = save.best[l.id];
            const stars = best?.version === l.version ? best.stars : 0;
            return (
              <li key={l.id}>
                <button type="button" className="row-btn level-row" disabled={support === 'none'} onClick={() => void open(i)} data-testid={`window-${l.id}`}>
                  <span className="level-num">{i + 1}</span>
                  <span className="level-title">
                    {loc(l.title)}
                    <span className="level-keys">{l.newCommands.map((c) => c.keys).join(' ') || strings.select.challenge}</span>
                  </span>
                  <Stars count={stars} label={strings.select.starsLabel(stars)} />
                  <span className="level-best">{stars ? strings.select.best(best!.keys) : ''}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </main>
    );
  }

  const rec = level.recommended.commands.length * 2;
  const goal = level.goals[play.goal];
  const stars = starsFor(true, play.keys.length, rec, play.hints);
  return (
    <main className="windows" data-testid="windows-play" data-level={level.id}>
      <header className="game-header">
        <button type="button" className="btn btn-quiet" onClick={close} data-testid="windows-back">
          ← {t.title}
        </button>
        <h1 className="game-title">
          {index + 1}. {loc(level.title)}
        </h1>
        <span className="header-actions">
          <button type="button" className="btn" onClick={hint} disabled={done || play.hints >= 2}>
            {t.hint}
          </button>
          <button type="button" className="btn" onClick={() => start(index)}>
            {t.restart}
          </button>
        </span>
      </header>

      {!ready ? (
        <section className="panel win-paused" role="alert" data-testid="windows-paused">
          <h2 className="panel-title">{t.pausedTitle}</h2>
          <p>
            <CodeText text={t.paused} />
          </p>
          <div className="actions">
            <button type="button" className="btn btn-primary" onClick={() => void lock()} data-testid="windows-resume" autoFocus>
              {t.resume}
            </button>
          </div>
          {refused && <p className="dim">{t.refused}</p>}
        </section>
      ) : done ? (
        <Result level={level} play={play} stars={stars} last={index + 1 === WINDOW_LEVELS.length} onNext={() => (index + 1 < WINDOW_LEVELS.length ? start(index + 1) : close())} onAgain={() => start(index)} onList={close} />
      ) : (
        <section className="panel" aria-label={pageStrings.game.mission}>
          {level.intro.map((line) => (
            <p key={line.en}>
              <CodeText text={loc(line)} />
            </p>
          ))}
          {level.hints.slice(0, play.hints).map((h) => (
            <p key={h.en} className="win-hint">
              ⓘ <CodeText text={loc(h)} />
            </p>
          ))}
        </section>
      )}

      <div className="win-board">
        <div className="win-screen" data-testid="win-screen" data-layout={layoutText(play.state)}>
          <Windows layout={play.state.layout} active={play.state.active} goal={goalFile(goal)} />
        </div>
        {goal && 'layout' in goal && (
          <div>
            <h2 className="panel-title">{t.makeThis}</h2>
            <LayoutPicture goal={goal.layout} />
          </div>
        )}
      </div>

      <Spoken text={done ? pageStrings.game.done : pageStrings.game.goalProgress(play.goal, level.goals.length)} />
      <div className="status-bar">
        <span data-testid="win-waiting">{play.waiting ? '<C-w>…' : '-- NORMAL --'}</span>
        <span>{done ? pageStrings.game.done : pageStrings.game.goalProgress(play.goal, level.goals.length)}</span>
        <span>
          {pageStrings.game.keys}
          {strings.colon}
          <strong data-testid="win-keys">{play.keys.length}</strong>
          <span className="dim">
            {' '}
            · {stars >= 2 ? pageStrings.game.starsNow(stars, keysForStars(stars as 2 | 3, rec)) : pageStrings.game.oneStar}
          </span>
        </span>
      </div>
      <p className="hint" aria-live="polite" data-testid="win-note">
        {play.note ? <CodeText text={`ⓘ ${play.note}`} /> : ' '}
      </p>
      {!done && (
        <p className="dim allowed">
          {pageStrings.game.allowed}
          {strings.colon}
          {level.allowed.map((c) => (
            <kbd key={c}>{`<C-w>${c}`}</kbd>
          ))}
        </p>
      )}
      {support === 'lock' && ready && <p className="dim small">{t.leave}</p>}
    </main>
  );
}

function Result({ level, play, stars, last, onNext, onAgain, onList }: { level: WindowLevel; play: Play; stars: number; last: boolean; onNext: () => void; onAgain: () => void; onList: () => void }) {
  const rec = windowKeys(level.recommended.commands);
  // The goal that cost the most extra keys.
  const worst = coachWindows(level, play.keys).reduce((a, b) => (b.used.length - b.shortest.length > a.used.length - a.shortest.length ? b : a));
  const extra = worst.used.length - worst.shortest.length;
  return (
    <section className="panel win-result" data-testid="windows-result">
      <p>
        <Stars count={stars} label={strings.select.starsLabel(stars)} large /> {t.finished(play.keys.length, rec.length)}
      </p>
      <h2 className="panel-title">{t.coach}</h2>
      <p data-testid="windows-coach">
        <CodeText text={extra > 0 ? t.shorter(worst.goal + 1, worst.used.length, worst.shortest.join(''), worst.shortest.length) : t.perfect} />
      </p>
      <p>
        <CodeText text={loc(level.recommended.reason)} />
      </p>
      <dl className="win-keys">
        <dt>{t.yours}</dt>
        <dd>
          <KeyChips keys={play.keys} />
        </dd>
        <dt>{t.recommended}</dt>
        <dd>
          <KeyChips keys={rec} />
        </dd>
      </dl>
      <div className="actions">
        <button type="button" className="btn btn-primary" onClick={onNext} data-testid="windows-next">
          {last ? t.finishAll : t.next}
        </button>
        <button type="button" className="btn" onClick={onAgain}>
          {t.again}
        </button>
        <button type="button" className="btn btn-quiet" onClick={onList}>
          {t.list}
        </button>
      </div>
    </section>
  );
}
