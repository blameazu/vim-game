import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Level, PlayMode, PlayRecord } from './core/types';
import { STORAGE_KEY, addRecord, browserStore, loadSave, writeSave, type KeyValueStore, type SaveData } from './core/storage';
import { mergeSaves, withoutReset } from './core/merge';
import { sameSave } from './core/cloud';
import { DAILY_GOAL, STORAGE_KEY as ENDLESS_KEY, dayStreak, emptyEndless, parseEndless } from './core/endless';
import { ghostFor } from './core/ghost';
import { loadSettings, saveSettings, type LanguagePref, type Look, type Settings, type TextSize } from './core/settings';
import { cheatSheet, coachCommands, isUnlocked, learnedCommands, learnedSoFar, saveFinishedPlay, topicCommands } from './core/progress';
import { addDays, dailyResult, shareText, utcDate } from './core/daily';
import { golfResult, golfShareText } from './core/golf';
import { GOLF_AFTER, golfDate, golfFromId } from './levels/golf';
import { applyReview } from './core/review';
import { effectiveLook, growthChange, rankOf, syncGrowth, xpOf } from './core/growth';
import { newAchievements, syncAchievements } from './core/achievements';
import { ensureWeek, syncQuests } from './core/quests';
import { DAILY_BEGINNER, LEVELS, TASKS, levelById, nextLevel } from './levels';
import { kataFromId, newKataSeed, type KataSetId } from './levels/kata';
import { extraOpen } from './ui/Home';
import { loc, strings } from './i18n';
import { LevelSelect } from './ui/LevelSelect';
// The editor (CodeMirror) is only needed once a level starts: load it then.
const GameScreen = lazyScreen(() => import('./ui/GameScreen').then((m) => m.GameScreen));
const EndlessScreen = lazyScreen(() => import('./ui/EndlessScreen').then((m) => m.EndlessScreen));
const ResultScreen = lazyScreen(() => import('./ui/ResultScreen').then((m) => m.ResultScreen));
import { CheatSheet } from './ui/CheatSheet';
import { ContinueBar, Home, Tasks } from './ui/Home';
import { Intro } from './ui/Intro';
import { ChapterCard, EndlessInvite } from './ui/Milestone';
import { chapterJustDone, inviteToEndless, isNewcomer } from './core/newcomer';
import { PracticePanel } from './ui/KataPanel';
import { sandboxId, sandboxIndex, sandboxLevel } from './levels/sandbox';
import { StatsScreen } from './ui/StatsScreen';
import { Dojo, GrowthNote } from './ui/Dojo';
import { SettingsPanel } from './ui/SettingsPanel';
import { StatsAsk } from './ui/StatsAsk';
import { useAnonStats } from './ui/useAnonStats';
import { clearStats } from './core/anonStats';
import { emptySave } from './core/storage';
import { ShareBox } from './ui/ShareBox';
import { lazyScreen } from './ui/lazyScreen';
import { ErrorBoundary } from './ui/ErrorBoundary';
import { useCloud } from './ui/useCloud';
import { AccountPanel } from './ui/AccountPanel';
import { FeedbackForm } from './ui/FeedbackForm';
import { useRouter, siteUrl } from './ui/useRouter';
import { NavBar, ProfileScreen } from './ui/Profile';
import { LeaderboardScreen } from './ui/LeaderboardScreen';
import { LevelBoardPanel } from './ui/LevelBoardPanel';
import { Monk } from './ui/Monk';
import { SoundButton } from './ui/SoundButton';
import { initSound, sfx } from './ui/sound';

/** Copy growth evidence and newly earned achievements into the save. */
function grow(save: SaveData, today: string): SaveData {
  let s = syncGrowth(save, levelById);
  s = ensureWeek({ save: s, main: LEVELS, levelById, dailiesOpen: extraOpen(DAILY_BEGINNER[0]!, s), learned: learnedSoFar(LEVELS, s) }, today);
  s = syncQuests(s, levelById);
  return syncAchievements({ save: s, main: LEVELS, tasks: TASKS, levelById });
}
const todayNow = () => utcDate(new Date());
/** Any playable level: main, extra, or a kata round. */
const findLevel = (id: string): Level | undefined => levelById(id) ?? kataFromId(id)?.level ?? golfFromId(id);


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
  // The title already names the set; the label gives the round number.
  if (mode?.kind === 'kata') return strings.kata.label(kataFromId(level.id)?.seed ?? 0);
  // The title already has the date.
  if (mode?.kind === 'golf') return '';
  return `${LEVELS.indexOf(level) + 1}.`;
}

/** What a command does, from the level that teaches it (endless practice). */
const COMMAND_TEXT = new Map<string, import('./core/types').Localized>();
for (const l of LEVELS) for (const c of l.newCommands) {
  const k = c.keys === '1-9' ? 'count' : c.keys;
  if (!COMMAND_TEXT.has(k)) COMMAND_TEXT.set(k, c.description);
}
const describeCommand = (cmd: string) => {
  const own = strings.endless.editSkills[cmd];
  if (own) return own;
  const d = COMMAND_TEXT.get(cmd);
  return d ? loc(d) : '';
};

/** Today's endless rounds and the days in a row, for the practice panel (never stops the home screen). */
function endlessToday(store: KeyValueStore | null, today: string) {
  try {
    const d = parseEndless(store?.getItem(ENDLESS_KEY) ?? null);
    return { today: d.days[today] ?? 0, goal: DAILY_GOAL, days: dayStreak(d, today) };
  } catch {
    return undefined;
  }
}

/** Endless rounds ever finished: once tried, the result screen stops pointing there. */
function endlessRounds(store: KeyValueStore | null): number {
  try {
    return parseEndless(store?.getItem(ENDLESS_KEY) ?? null).totalRounds;
  } catch {
    return 0;
  }
}

function isTouchOnly(): boolean {
  if (typeof matchMedia !== 'function') return false;
  return matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches;
}

export function App() {
  const store = useMemo(() => browserStore(), []);
  // Older saves get their growth evidence from their records at once.
  const [save, setSave] = useState<SaveData>(() => grow(loadSave(store), todayNow()));
  const [storageOk, setStorageOk] = useState(store !== null);
  const { screen, go, home } = useRouter();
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
  const rankInfo = rankOf(xpOf(save, LEVELS, TASKS).total);
  const rank = rankInfo.rank;
  const look: Look = effectiveLook(settings.look, rank);
  useEffect(() => {
    // Pure terminal mode turns every cosmetic off, the cursor color too.
    document.documentElement.dataset.cursor = settings.terminal ? 'classic' : look.cursor;
    document.documentElement.dataset.terminal = String(settings.terminal);
  }, [look.cursor, settings.terminal]);
  // Buttons outside this component change the sound setting through here.
  useEffect(() => initSound(settings.sound, (sound) => updateSettings({ sound })), [settings.sound, updateSettings]);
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
  // Another tab saved: take its progress in, or the next save from this tab would drop it.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY || !e.newValue) return;
      const theirs = loadSave(store);
      // The other tab wrote after it saw this tab's reset, if there was one: only its own word counts.
      const next = mergeSaves(withoutReset(saveRef.current), theirs);
      if (sameSave(next, saveRef.current)) return;
      saveRef.current = next;
      setSave(next);
      if (!sameSave(next, theirs)) writeSave(store, next);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [store]);
  const commit = useCallback(
    (next: SaveData) => {
      saveRef.current = next;
      setSave(next);
      if (!writeSave(store, next)) setStorageOk(false);
    },
    [store],
  );
  const cloud = useCloud(store, saveRef, (next) => commit(grow(next, todayNow())));
  const stat = useAnonStats(cloud.api, store, cloud.enabled && settings.stats === true);
  const answerStats = (on: boolean) => {
    if (!on) clearStats(store);
    updateSettings({ stats: on });
  };
  const withMode = (r: PlayRecord, mode: PlayMode | undefined): PlayRecord => (mode ? { ...r, mode } : r);

  // From the game or a result, the next play replaces that history entry: back always leads out of the game.
  const play = useCallback(
    (levelId: string, mode?: PlayMode) => {
      const inGame = screen.name === 'play' || screen.name === 'result';
      const attempt = screen.name === 'play' && screen.levelId === levelId ? screen.attempt + 1 : 0;
      go({ name: 'play', levelId, attempt, ...(mode ? { mode } : {}) }, inGame ? 'replace' : 'push');
    },
    [screen, go],
  );
  const toSelect = home;
  const toEndless = () => go({ name: 'endless' }, 'push');
  const today = utcDate(new Date(now));
  // A new week brings new quests, even while the game stays open.
  useEffect(() => {
    const next = grow(saveRef.current, today);
    if (next !== saveRef.current) commit(next);
  }, [today, commit]);

  // Free practice uses every command learned so far. Built once per text and command set:
  // the game screen treats a new level object as a new level.
  const learned = useMemo(() => [...learnedSoFar(LEVELS, save)].join(' '), [save]);
  const practiceIndex = screen.name === 'play' ? sandboxIndex(screen.levelId) : null;
  const practiceLevel = useMemo(
    () =>
      practiceIndex === null
        ? undefined
        : sandboxLevel(practiceIndex, learned ? learned.split(' ') : [], { en: strings.sandbox.title }, strings.sandbox.intro.map((en) => ({ en }))),
    [practiceIndex, learned],
  );

  let body: React.ReactNode = null;
  const found = screen.name === 'play' || screen.name === 'result' ? (practiceLevel ?? findLevel(screen.levelId)) : undefined;
  // An address for a level that does not exist, or one that is still locked, goes home.
  const mainIndex = found ? LEVELS.indexOf(found) : -1;
  // The daily shortest opens after chapter 4, for today (and yesterday, for a play across midnight).
  const golfDay = found ? golfDate(found.id) : null;
  const golfClosed = golfDay !== null && (!save.best[GOLF_AFTER] || (golfDay !== today && golfDay !== addDays(today, -1)));
  // Daily puzzles, real tasks and kata open with their level too, and tomorrow's daily is not out yet.
  const extraClosed = !!found && mainIndex < 0 && !practiceLevel && !extraOpen(found, save);
  const inFuture = (screen.name === 'play' || screen.name === 'result') && screen.mode?.kind === 'daily' && screen.mode.date > utcDate(new Date());
  const badAddress =
    (screen.name === 'play' || screen.name === 'result') &&
    (!found ||
      extraClosed ||
      inFuture || (mainIndex >= 0 && !isUnlocked(LEVELS, mainIndex, save)) || (practiceLevel && Object.keys(save.best).length === 0) || golfClosed);
  // Without a server there is no leaderboard.
  const noBoard = screen.name === 'leaderboard' && !cloud.enabled;
  useEffect(() => {
    if (badAddress || noBoard) go({ name: 'select' }, 'replace');
  }, [badAddress, noBoard, go]);
  const level = badAddress ? undefined : found;
  // Anonymous stats: each start of a main level from the level list (a retry is a new start).
  const statLevel = screen.name === 'play' && !screen.mode && level && mainIndex >= 0 ? level : null;
  const statAttempt = screen.name === 'play' ? screen.attempt : -1;
  useEffect(() => {
    if (statLevel) stat({ level: statLevel.id, version: statLevel.version, kind: 'start' });
  }, [statLevel, statAttempt, stat]);
  if (screen.name === 'profile') {
    const tab = screen.tab;
    body = (
      <ProfileScreen tab={tab} go={go}>
        {tab === 'growth' && <Dojo save={save} today={today} look={look} terminal={settings.terminal} onLook={(l) => updateSettings({ look: l })} onBack={toSelect} />}
        {tab === 'records' && (
          <>
            <StatsScreen save={save} today={today} />
            <CheatSheet entries={cheatSheet(LEVELS, save)} open />
          </>
        )}
        {tab === 'settings' && (
          <SettingsPanel
            account={cloud.enabled ? <AccountPanel cloud={cloud} /> : undefined}
            feedback={cloud.enabled ? <FeedbackForm cloud={cloud} /> : undefined}
            textSize={settings.textSize}
            onTextSize={setTextSize}
            language={settings.language}
            onLanguage={setLanguage}
            sound={settings.sound}
            onSound={(sound) => {
              updateSettings({ sound });
              if (sound !== 'off') window.setTimeout(() => sfx.hit(0), 50);
            }}
            terminal={settings.terminal}
            onTerminal={(terminal) => updateSettings({ terminal })}
            {...(cloud.enabled ? { stats: settings.stats, onStats: answerStats } : {})}
            onReset={() => {
              // The time tells every other device and tab to drop what was played before it.
              try {
                store?.setItem(ENDLESS_KEY, JSON.stringify(emptyEndless()));
              } catch {
                // Blocked storage holds nothing to delete.
              }
              const saved = grow({ ...emptySave(), reset: { at: new Date().toISOString(), by: cloud.account?.username ?? '' } }, today);
              commit(saved);
              cloud.sync();
            }}
          />
        )}
      </ProfileScreen>
    );
  } else if (screen.name === 'endless') {
    body = <EndlessScreen store={store} today={today} describe={describeCommand} onExit={toSelect} />;
  } else if (screen.name === 'leaderboard' && !noBoard) {
    body = <LeaderboardScreen cloud={cloud} levels={LEVELS} levelId={screen.levelId} save={save} />;
  } else if (!level) {
    body = (
      <LevelSelect
        levels={LEVELS}
        save={save}
        onPlay={(id) => play(id)}
        lead={
          <ContinueBar
            save={save}
            onPlay={play}
            {...(settings.terminal ? {} : { monk: <Monk gi={look.gi} belt={rankInfo.belt} scale={3} label={strings.growth.monkLabel(rank, strings.growth.belts[rankInfo.belt] ?? rankInfo.belt)} /> })}
          />
        }
        side={isNewcomer(save) ? <Intro onEndless={toEndless} /> :
          <>
            <Home save={save} today={today} now={now} onPlay={play} />
            <PracticePanel save={save} today={today} onPlay={play} onSandbox={() => play(sandboxId(0))} onEndless={toEndless} endless={endlessToday(store, today)} />
          </>
        }
        sideLabel={isNewcomer(save) ? strings.intro.sideLabel : strings.select.sideLabel}
        bottom={isNewcomer(save) ? undefined : <Tasks save={save} onPlay={play} />}
      />
    );
  } else if (screen.name === 'play') {
    const mode = screen.mode;
    const finishPlay = (raw: PlayRecord) => {
      const r = withMode(raw, mode);
      const before = saveRef.current;
      const { save: played, known } = saveFinishedPlay(before, level, r);
      const next = grow(applyReview(played, r, new Date()), todayNow());
      commit(next);
      cloud.sync();
      if (!mode && mainIndex >= 0) stat({ level: level.id, version: level.version, kind: 'finish', keys: r.totalKeys, stars: r.stars, hint: r.hintsUsed > 0 });
      return { r, before, next, known };
    };
    const hasBoard = cloud.enabled && (mainIndex >= 0 || mode?.kind === 'golf');
    body = (
      <GameScreen
        key={`${level.id}:${screen.attempt}`}
        level={level}
        levelLabel={practiceIndex === null ? modeLabel(level, mode, today) : ''}
        {...(practiceIndex === null ? {} : { onAnotherText: () => play(sandboxId(practiceIndex + 1)) })}
        onComplete={(raw) => {
          const { r, before, next, known } = finishPlay(raw);
          const growth = growthChange(before, next, LEVELS, TASKS);
          const earned = newAchievements(before, next);
          const quests = next.growth.quests.filter((q) => !before.growth.quests.includes(q));
          // Only against this version of the level: an older one may have needed other keys.
          const old = before.best[level.id];
          const improvedFrom = old && old.levelVersion === level.version && r.totalKeys < old.keys ? old.keys : undefined;
          const chapterDone = mode ? null : chapterJustDone(LEVELS, level, before);
          const invite = !mode && inviteToEndless(LEVELS, level, before, endlessRounds(store));
          go({ name: 'result', levelId: level.id, record: r, known, growth, earned, quests, ...(chapterDone ? { chapterDone } : {}), ...(invite ? { invite } : {}), ...(improvedFrom === undefined ? {} : { improvedFrom }), ...(mode ? { mode } : {}) }, 'replace');
        }}
        onAbandon={(r) => {
          // Left in the moment between the last key and the result screen: a finish like any other.
          if (r.completed) {
            finishPlay(r);
            return;
          }
          commit(addRecord(saveRef.current, withMode(r, mode)));
          if (!mode && mainIndex >= 0) stat({ level: level.id, version: level.version, kind: 'quit' });
        }}
        onRestart={() => play(level.id, mode)}
        onExit={toSelect}
        sidePanel={
          <>
            {hasBoard && <LevelBoardPanel cloud={cloud} level={level} save={save} size={3} testId="level-board" />}
            <CheatSheet entries={cheatSheet(LEVELS, save, level.id)} />
          </>
        }
        {...(settings.terminal ? {} : { monk: { gi: look.gi, belt: rankInfo.belt, label: strings.growth.monkLabel(rank, strings.growth.belts[rankInfo.belt] ?? rankInfo.belt) } })}
        ghost={ghostFor(save, level)}
        ghostOn={settings.ghost}
        onGhost={(ghost) => updateSettings({ ghost })}
      />
    );
  } else if (screen.name === 'result') {
    const mode = screen.mode;
    const next = mode ? undefined : nextLevel(level.id);
    const kataSet = mode?.kind === 'kata' ? (mode.set as KataSetId) : undefined;
    const nextKata = kataSet ? () => play(`kata-${kataSet}-${newKataSeed(kataSet, kataFromId(level.id)?.seed)}`, mode) : undefined;
    // After a real task, offer the next open task.
    const taskIndex = TASKS.findIndex((l) => l.id === level.id);
    const nextTask = mode?.kind === 'task' ? TASKS.slice(taskIndex + 1).find((l) => extraOpen(l, save)) : undefined;
    const growthNote = <GrowthNote change={screen.growth} earned={screen.earned} quests={screen.quests} save={save} look={look} terminal={settings.terminal} />;
    let extra: React.ReactNode = null;
    if (mode?.kind === 'daily') {
      const best = dailyResult(save, mode.date, mode.tier) ?? screen.record;
      const url = siteUrl();
      extra = <ShareBox text={shareText({ date: mode.date, tier: mode.tier, record: best, level, url })} />;
    } else if (mode?.kind === 'golf') {
      const { best, tries } = golfResult(save, mode.date);
      const keys = best?.totalKeys ?? screen.record.totalKeys;
      extra = <ShareBox text={golfShareText({ date: mode.date, keys, shortest: level.best.keys.length, tries: Math.max(1, tries), url: siteUrl() })} />;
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
        {...(screen.improvedFrom === undefined ? {} : { improvedFrom: screen.improvedFrom })}
        rankUp={mode?.kind !== 'golf' && screen.growth.rankAfter > screen.growth.rankBefore}
        hasNext={mode ? true : !!next}
        {...(nextKata ? { nextLabel: strings.kata.next } : nextTask ? { nextLabel: strings.result.nextTask } : mode ? { nextLabel: strings.result.home } : {})}
        extra={
          <>
            {/* The daily shortest gives no XP: no growth note. */}
            {screen.invite && <EndlessInvite onEndless={toEndless} />}
            {mode?.kind !== 'golf' && growthNote}
            {extra}
          </>
        }
        {...(screen.chapterDone ? { milestone: <ChapterCard done={screen.chapterDone} /> } : {})}
        {...(screen.invite ? { onEndless: toEndless } : {})}
        footer={
          <>
            {cloud.enabled && (mainIndex >= 0 || mode?.kind === 'golf') && <LevelBoardPanel cloud={cloud} level={level} save={save} size={5} testId="result-board" />}
            {cloud.enabled && settings.stats === null && <StatsAsk onAnswer={answerStats} />}
            <FeedbackForm cloud={cloud} level={level.id} />
          </>
        }
        onRetry={() => play(level.id, mode)}
        onNext={() => (nextKata ? nextKata() : nextTask ? play(nextTask.id, { kind: 'task' }) : mode ? toSelect() : next && play(next.id))}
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
        {(screen.name === 'play' || screen.name === 'result' || screen.name === 'endless') && <SoundButton />}
        <NavBar current={screen.name} go={go} account={cloud.enabled ? (cloud.account?.username ?? null) : undefined} />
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
      <ErrorBoundary onHome={toSelect} page={screen.name === 'profile' ? `profile-${screen.tab}` : screen.name}>
        <Suspense fallback={<p className="dim" role="status">{strings.loading}</p>}>{body}</Suspense>
      </ErrorBoundary>
    </div>
  );
}
