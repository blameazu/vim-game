import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Key, Level, PlayMode, PlayRecord } from './core/types';
import { addRecord, browserStore, loadSave, writeSave, type SaveData } from './core/storage';
import { loadSettings, saveSettings, type LanguagePref, type Look, type Settings, type TextSize } from './core/settings';
import { cheatSheet, coachCommands, learnedCommands, saveFinishedPlay, topicCommands } from './core/progress';
import { dailyResult, shareText, utcDate } from './core/daily';
import { applyReview } from './core/review';
import { effectiveLook, growthChange, rankOf, syncGrowth, xpOf, type GrowthChange } from './core/growth';
import { LEVELS, TASKS, levelById, nextLevel } from './levels';
import { extraOpen } from './ui/Home';
import { strings } from './i18n';
import { LevelSelect } from './ui/LevelSelect';
// The editor (CodeMirror) is only needed once a level starts: load it then.
const GameScreen = lazyScreen(() => import('./ui/GameScreen').then((m) => m.GameScreen));
const ResultScreen = lazyScreen(() => import('./ui/ResultScreen').then((m) => m.ResultScreen));
import { CheatSheet } from './ui/CheatSheet';
import { Home, Tasks } from './ui/Home';
import { StatsScreen } from './ui/StatsScreen';
import { Dojo, DojoCard, GrowthNote } from './ui/Dojo';
import { ShareBox } from './ui/ShareBox';
import { lazyScreen } from './ui/lazyScreen';
import { ErrorBoundary } from './ui/ErrorBoundary';

type Known = { keys: Key[]; proven: boolean; mine: boolean };
type Screen =
  | { name: 'select' }
  | { name: 'stats' }
  | { name: 'dojo' }
  | { name: 'play'; levelId: string; attempt: number; mode?: PlayMode }
  | { name: 'result'; levelId: string; record: PlayRecord; known: Known; mode?: PlayMode; growth: GrowthChange };

/** Commands the coach may suggest. Extras allow only commands taught before they open. */
function coachSet(level: Level): Set<string> {
  const i = LEVELS.indexOf(level);
  if (i >= 0) return coachCommands(LEVELS, i);
  const after = LEVELS.findIndex((l) => l.id === level.unlockAfter);
  const learned = learnedCommands(LEVELS, after);
  return new Set(level.allowed.filter((c) => learned.has(c)));
}

function modeLabel(level: Level, mode: PlayMode | undefined, today: string): string {
  const m = strings.modeLabel;
  if (mode?.kind === 'daily') return m.daily(strings.home.tier[mode.tier] ?? mode.tier, mode.date === today ? null : mode.date);
  if (mode?.kind === 'review') return m.review(mode.command);
  if (mode?.kind === 'task') return m.task;
  return `${LEVELS.indexOf(level) + 1}.`;
}

function isTouchOnly(): boolean {
  if (typeof matchMedia !== 'function') return false;
  return matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches;
}

export function App() {
  const store = useMemo(() => browserStore(), []);
  // Older saves get their growth evidence from their records at once.
  const [save, setSave] = useState<SaveData>(() => syncGrowth(loadSave(store), levelById));
  const [storageOk, setStorageOk] = useState(store !== null);
  const [screen, setScreen] = useState<Screen>({ name: 'select' });
  const touchOnly = useMemo(isTouchOnly, []);
  const [settings, setSettings] = useState<Settings>(() => loadSettings(store));
  useEffect(() => {
    document.documentElement.dataset.textSize = settings.textSize;
  }, [settings.textSize]);
  const updateSettings = useCallback(
    (change: Partial<Settings>) => {
      const next: Settings = { ...settings, ...change };
      setSettings(next);
      saveSettings(store, next);
    },
    [settings, store],
  );
  const rank = rankOf(xpOf(save, LEVELS, TASKS).total).rank;
  const look: Look = effectiveLook(settings.look, rank);
  useEffect(() => {
    // Pure terminal mode turns every cosmetic off, the cursor color too.
    document.documentElement.dataset.cursor = settings.terminal ? 'classic' : look.cursor;
  }, [look.cursor, settings.terminal]);
  // Screens read their text when they load, so a new language needs a reload (progress is already saved).
  const setLanguage = useCallback(
    (language: LanguagePref) => {
      if (language === settings.language) return;
      saveSettings(store, { ...settings, language });
      window.location.reload();
    },
    [settings, store],
  );
  const setTextSize = useCallback(
    (textSize: TextSize) => {
      const next: Settings = { ...settings, textSize };
      setSettings(next);
      saveSettings(store, next);
    },
    [settings, store],
  );
  // Ticks every 30 s so the daily puzzles and countdown change at UTC midnight.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const saveRef = useRef(save);
  useEffect(() => {
    // Store the growth evidence found on start (no-op for an unchanged save).
    if (store && JSON.stringify(saveRef.current.growth) !== JSON.stringify(loadSave(store).growth)) writeSave(store, saveRef.current);
  }, [store]);
  const commit = useCallback(
    (next: SaveData) => {
      saveRef.current = next;
      setSave(next);
      if (!writeSave(store, next)) setStorageOk(false);
    },
    [store],
  );
  const withMode = (r: PlayRecord, mode: PlayMode | undefined): PlayRecord => (mode ? { ...r, mode } : r);

  const play = useCallback((levelId: string, mode?: PlayMode) => {
    setScreen((s) => ({ name: 'play', levelId, attempt: s.name === 'play' ? s.attempt + 1 : 0, ...(mode ? { mode } : {}) }));
  }, []);
  const toSelect = useCallback(() => setScreen({ name: 'select' }), []);
  const today = utcDate(new Date(now));

  let body: React.ReactNode = null;
  const level = screen.name === 'select' || screen.name === 'stats' || screen.name === 'dojo' ? undefined : levelById(screen.levelId);
  if (screen.name === 'stats') {
    body = <StatsScreen save={save} today={today} onBack={toSelect} />;
  } else if (screen.name === 'dojo') {
    body = (
      <Dojo
        save={save}
        today={today}
        look={look}
        terminal={settings.terminal}
        onLook={(l) => updateSettings({ look: l })}
        onTerminal={(terminal) => updateSettings({ terminal })}
        onBack={toSelect}
      />
    );
  } else if (!level) {
    body = (
      <LevelSelect
        levels={LEVELS}
        save={save}
        onPlay={(id) => play(id)}
        onReplaceSave={(next) => commit(syncGrowth(next, levelById))}
        top={
          <>
            <Home save={save} today={today} now={now} onPlay={play} />
            <DojoCard save={save} look={look} terminal={settings.terminal} onOpen={() => setScreen({ name: 'dojo' })} />
          </>
        }
        bottom={<Tasks save={save} onPlay={play} />}
        onStats={() => setScreen({ name: 'stats' })}
        textSize={settings.textSize}
        onTextSize={setTextSize}
        language={settings.language}
        onLanguage={setLanguage}
      />
    );
  } else if (screen.name === 'play') {
    const mode = screen.mode;
    body = (
      <GameScreen
        key={`${level.id}:${screen.attempt}`}
        level={level}
        levelLabel={modeLabel(level, mode, today)}
        onComplete={(raw) => {
          const r = withMode(raw, mode);
          const before = saveRef.current;
          let { save: next, known } = saveFinishedPlay(before, level, r);
          next = applyReview(next, r, new Date());
          next = syncGrowth(next, levelById);
          commit(next);
          const growth = growthChange(before, next, LEVELS, TASKS);
          setScreen({ name: 'result', levelId: level.id, record: r, known, growth, ...(mode ? { mode } : {}) });
        }}
        onAbandon={(r) => commit(addRecord(saveRef.current, withMode(r, mode)))}
        onRestart={() => play(level.id, mode)}
        onExit={toSelect}
        sidePanel={<CheatSheet entries={cheatSheet(LEVELS, save, level.id)} />}
      />
    );
  } else if (screen.name === 'result') {
    const mode = screen.mode;
    const next = mode ? undefined : nextLevel(level.id);
    // After a real task, offer the next open task.
    const taskIndex = TASKS.findIndex((l) => l.id === level.id);
    const nextTask = mode?.kind === 'task' ? TASKS.slice(taskIndex + 1).find((l) => extraOpen(l, save)) : undefined;
    const growthNote = <GrowthNote change={screen.growth} save={save} look={look} terminal={settings.terminal} />;
    let extra: React.ReactNode = null;
    if (mode?.kind === 'daily') {
      const best = dailyResult(save, mode.date, mode.tier) ?? screen.record;
      const url = `${location.origin}${location.pathname}`;
      extra = <ShareBox text={shareText({ date: mode.date, tier: mode.tier, record: best, level, url })} />;
    } else if (mode?.kind === 'review') {
      const good = screen.record.stars === 3 && screen.record.hintsUsed === 0;
      extra = (
        <p className="dim" data-testid="review-note">
          {good ? strings.result.practiceDone : strings.result.practiceAgain}
        </p>
      );
    }
    body = (
      <ResultScreen
        level={level}
        record={screen.record}
        learned={coachSet(level)}
        topic={topicCommands(LEVELS, level)}
        known={screen.known}
        hasNext={mode ? true : !!next}
        {...(nextTask ? { nextLabel: strings.result.nextTask } : mode ? { nextLabel: strings.result.home } : {})}
        extra={
          <>
            {growthNote}
            {extra}
          </>
        }
        onRetry={() => play(level.id, mode)}
        onNext={() => (nextTask ? play(nextTask.id, { kind: 'task' }) : mode ? toSelect() : next && play(next.id))}
        onLevels={toSelect}
      />
    );
  }

  return (
    <div className="app">
      <header className="app-header">
        <span className="logo" aria-hidden="true">
          &gt;_
        </span>
        <span className="app-title">{strings.appTitle}</span>
        <span className="dim small tagline">{strings.appTagline}</span>
      </header>
      {touchOnly && (
        <p className="notice" role="note">
          ⌨ {strings.mobileNotice}
        </p>
      )}
      {!storageOk && (
        <p className="notice" role="note">
          ⓘ {strings.storageNotice}
        </p>
      )}
      <ErrorBoundary onHome={toSelect}>
        <Suspense fallback={<p className="dim" role="status">{strings.loading}</p>}>{body}</Suspense>
      </ErrorBoundary>
    </div>
  );
}
