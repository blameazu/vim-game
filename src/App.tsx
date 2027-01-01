import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Level, LevelInfo, PlayMode, PlayRecord } from './core/types';
import { STORAGE_KEY, addRecord, browserStore, canWrite, loadSave, writeSave, type KeyValueStore, type SaveData } from './core/storage';
import { mergeSaves, withoutReset } from './core/merge';
import { sameSave } from './core/cloud';
import { DAILY_GOAL, dayStreak, drillOf, wentWell } from './core/endlessData';
import { loadEndless, resetEndless } from './core/endlessSync';
import { loadSettings, saveSettings, type LanguagePref, type Look, type Settings, type TextSize } from './core/settings';
import { bestStars, coachCommands, firstUnfinished, isPast, isUnlocked, learnedCommands, learnedSoFar, saveFinishedPlay, topicCommands } from './core/progress';
import { addDays, utcDate } from './core/daily';
import { GOLF_AFTER, golfDate, golfForDate, golfFromId } from './levels/golf';
import { applyReview, missedForEndless, missedLately, reviewMode, oneMore, reviewQueue, teaches } from './core/review';
import { freshOf } from './core/fresh';
import { effectiveLook, growthChange, rankIn, syncGrowth } from './core/growth';
import { newAchievements, syncAchievements } from './core/achievements';
import { ensureWeek, keepWeek, syncQuests } from './core/quests';
import { DAILY_ADVANCED, DAILY_BEGINNER, LEVELS, TASKS, levelById, nextLevel } from './levels/outline';
import { kataFromId, newKataSeed, type KataSetId } from './levels/kata';
import { loadStartLetters } from './fonts/ahead';
import { loadLevelText, loc, strings } from './i18n';
import { LevelSelect } from './ui/LevelSelect';
// Only the home screen loads at once. The other pages load when they open (the editor only with a level).
const PlayPage = lazyScreen(() => import('./ui/PlayPage').then((m) => m.PlayPage));
const EndlessScreen = lazyScreen(() => import('./ui/EndlessScreen').then((m) => m.EndlessScreen));
const DuskScreen = lazyScreen(() => import('./ui/DuskScreen').then((m) => m.DuskScreen));
const WindowsScreen = lazyScreen(() => import('./ui/WindowsScreen').then((m) => m.WindowsScreen));
const ResultPage = lazyScreen(() => import('./ui/ResultPage').then((m) => m.ResultPage));
const ProfilePage = lazyScreen(() => import('./ui/ProfilePage').then((m) => m.ProfilePage));
const RealVimPage = lazyScreen(() => import('./ui/RealVimPage').then((m) => m.RealVimPage));
const ChaptersPage = lazyScreen(() => import('./ui/ChaptersPage').then((m) => m.ChaptersPage));
const LeaderboardScreen = lazyScreen(() => import('./ui/LeaderboardScreen').then((m) => m.LeaderboardScreen));
import { ContinueBar, Home, SoFar, Tasks, extraOpen, nextOfToday, openLevels, tasksToDo } from './ui/Home';
import { Intro } from './ui/Intro';
import { commandText, endlessText } from './ui/commandText';
import { COMEBACK_DAYS, daysAway, settledIn } from './core/comeback';
import { answerOf } from './core/answer';
import { DAILY_SET_AFTER, chapterJustDone, inviteToEndless, isNewcomer } from './core/newcomer';
import { PracticePanel } from './ui/KataPanel';
import { sandboxId, sandboxIndex, sandboxLevel } from './levels/sandbox';
import { useAnonStats } from './ui/useAnonStats';
import { clearStats } from './core/anonStats';
import { emptySave } from './core/storage';
import { WINDOWS_KEY, emptyWindows } from './core/windowsSave';
import { lazyScreen } from './ui/lazyScreen';
import { storeForOffline } from './ui/offline';
import { useUpdate } from './ui/update';
import { ErrorBoundary } from './ui/ErrorBoundary';
import { useCloud } from './ui/useCloud';
import { SWAP_KEY } from './core/whoPlayed';
import { pageTitle } from './ui/pageTitle';
import { useRouter } from './ui/useRouter';
import { NavBar, PageLink } from './ui/NavBar';
import { Horizon } from './ui/WayMap';
import { pathOf } from './ui/routes';
import { PageFocus } from './ui/focus';
import { KeyboardNote, useNeedsKeyboard } from './ui/KeyboardNote';
import { ChaptersLink, RealVimLink } from './ui/PageRows';
import { Monk } from './ui/Monk';
import { SoundButton } from './ui/SoundButton';
import { initSound } from './ui/sound';

/** Copy growth evidence and newly earned achievements into the save. */
function grow(save: SaveData, today: string): SaveData {
  let s = syncGrowth(save, levelById);
  s = ensureWeek({ save: s, main: LEVELS, levelById, dailiesOpen: [...DAILY_BEGINNER, ...DAILY_ADVANCED].some((l) => extraOpen(l, s) && bestStars(l, s) < 3), learned: learnedSoFar(LEVELS, s) }, today);
  s = syncQuests(s, levelById);
  return syncAchievements({ save: s, main: LEVELS, tasks: TASKS, levelById });
}
const todayNow = () => utcDate(new Date());
/** Any playable level: main, extra, or a kata round. */
const findLevel = (id: string): LevelInfo | undefined => levelById(id) ?? kataFromId(id)?.level ?? golfFromId(id);


/** Commands the coach may suggest. Extras allow only commands taught before they open. */
function coachSet(level: LevelInfo, save: SaveData): Set<string> {
  const i = LEVELS.indexOf(level);
  if (i >= 0) return coachCommands(LEVELS, i, save);
  const after = LEVELS.findIndex((l) => l.id === level.unlockAfter);
  const learned = learnedCommands(LEVELS, after, save);
  return new Set(level.allowed.filter((c) => learned.has(c)));
}

function modeLabel(level: LevelInfo, mode: PlayMode | undefined, today: string): string {
  const m = strings.modeLabel;
  if (mode?.kind === 'daily') return m.daily(strings.home.tier[mode.tier] ?? mode.tier, mode.date === today ? null : mode.date);
  if (mode?.kind === 'review') return mode.blind ? m.fromMemory : m.review(mode.command);
  if (mode?.kind === 'task') return m.task;
  // The title already names the set; the label gives the round number.
  if (mode?.kind === 'kata') return strings.kata.label(kataFromId(level.id)?.seed ?? 0);
  // The title already has the date.
  if (mode?.kind === 'golf') return '';
  return `${LEVELS.indexOf(level) + 1}.`;
}

/** Today's endless rounds and the days in a row, for the practice panel (never stops the home screen). */
function endlessToday(store: KeyValueStore | null, today: string) {
  const d = loadEndless(store).all;
  return { dates: Object.keys(d.days), today: d.days[today] ?? 0, goal: DAILY_GOAL, days: dayStreak(d, today), dailySet: d.dailySets[today]?.kpm ?? null, played: d.totalRounds > 0, farthest: d.dusk.best, went: wentWell(d) };
}

/** Endless rounds ever finished: once tried, the result screen stops pointing there. */
const endlessRounds = (store: KeyValueStore | null) => loadEndless(store).all.totalRounds;

export function App() {
  const store = useMemo(() => browserStore(), []);
  // Older saves get their growth evidence from their records at once.
  const [save, setSave] = useState<SaveData>(() => grow(loadSave(store), todayNow()));
  const [storageOk, setStorageOk] = useState(() => canWrite(store));
  const { screen, go, home } = useRouter();
  const noKeys = useNeedsKeyboard();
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
  const rankInfo = rankIn(save, LEVELS, TASKS);
  const rank = rankInfo.rank;
  const look: Look = effectiveLook(settings.look, rank);
  useEffect(() => {
    // Pure terminal mode turns every cosmetic off, the cursor color too.
    document.documentElement.dataset.cursor = settings.terminal ? 'classic' : look.cursor;
    document.documentElement.dataset.terminal = String(settings.terminal);
  }, [look.cursor, settings.terminal]);
  // Buttons outside this component change the sound setting through here.
  useEffect(() => initSound(settings.sound, (sound) => updateSettings({ sound })), [settings.sound, updateSettings]);
  // While a level is played, its result page loads in idle time: on a slow computer the first one took half a second (stage 78).
  const playing = screen.name === 'play';
  useEffect(() => {
    if (!playing) return;
    const load = () => void import('./ui/ResultPage').catch(() => {});
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(load, { timeout: 4000 });
      return () => window.cancelIdleCallback(id);
    }
    const id = window.setTimeout(load, 1500);
    return () => window.clearTimeout(id);
  }, [playing]);
  // Once the home screen shows, a level's files load: on a slow line they took a second after the press (stage 100).
  const atHome = screen.name === 'select';
  useEffect(() => {
    if (!atHome) return;
    const id = window.setTimeout(() => {
      performance.mark('home-shows'); // The load size tests count what came before this.
      document.documentElement.classList.remove('waiting'); // A link to a level that is still locked ends here.
      void Promise.all([import('./ui/PlayPage'), loadLevelText()]).then(loadStartLetters).catch(() => {}).then(storeForOffline);
    }, 50);
    return () => window.clearTimeout(id);
  }, [atHome]);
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
  // Ticks every 30 s so the daily puzzles and countdown change at UTC midnight, and at once in a tab left open overnight.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const id = window.setInterval(tick, 30_000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);

  useUpdate(screen, storageOk);

  const saveRef = useRef(save);
  useEffect(() => {
    // Store the growth evidence found on start (no-op for an unchanged save).
    if (store && JSON.stringify(saveRef.current.growth) !== JSON.stringify(loadSave(store).growth)) writeSave(store, saveRef.current);
  }, [store]);
  // Another tab saved: take its progress in, or the next save from this tab would drop it.
  const swapped = useRef(false);
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      // Another player's progress took over in another tab: start again with it, never mix the two.
      if (e.key === SWAP_KEY) {
        swapped.current = true;
        window.location.reload();
      }
      if (swapped.current) return;
      if (e.key !== STORAGE_KEY || !e.newValue) return;
      const theirs = loadSave(store);
      // The other tab wrote after it saw this tab's reset, if there was one: only its own word counts.
      const next = mergeSaves(withoutReset(saveRef.current), theirs);
      if (sameSave(next, saveRef.current)) return;
      saveRef.current = next;
      setSave(next);
      if (!sameSave(next, theirs)) writeSave(store, next);
    };
    // The Back button can bring a page back as it was left. It heard nothing from other tabs meanwhile, and its
    // next save would undo theirs.
    const onShow = (e: PageTransitionEvent) => {
      if (!e.persisted) return;
      swapped.current = true;
      window.location.reload();
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener('pageshow', onShow);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('pageshow', onShow);
    };
  }, [store]);
  const commit = useCallback(
    (next: SaveData) => {
      // About to start again with newer progress: an answer that arrives now must not write the old one back.
      if (swapped.current) return;
      saveRef.current = next;
      setSave(next);
      setStorageOk(writeSave(store, next));
    },
    [store],
  );
  // The browser had no room for the last save: try again now and then, or a level finished since is only in this tab.
  useEffect(() => {
    if (storageOk || !store) return;
    const again = () => {
      if (!swapped.current && canWrite(store) && writeSave(store, mergeSaves(saveRef.current, loadSave(store)))) setStorageOk(true);
    };
    const timer = window.setInterval(again, 10_000);
    document.addEventListener('visibilitychange', again);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', again);
    };
  }, [store, storageOk]);
  const cloud = useCloud(store, saveRef, (next) => commit(grow(keepWeek(next, saveRef.current, todayNow()), todayNow())));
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
  const toWindows = () => go({ name: 'windows' }, 'push');
  const today = utcDate(new Date(now));
  // Endless practice saves by itself: send it when the player leaves it.
  const practicing = screen.name === 'endless' || screen.name === 'dusk';
  const syncCloud = useRef(cloud.sync);
  syncCloud.current = cloud.sync;
  useEffect(() => (practicing ? () => syncCloud.current() : undefined), [practicing]);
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

  // Back after a break: a warm-up comes before the next level, for the rest of this day.
  const listsReviews = screen.name === 'select' || screen.name === 'result';
  const { back, queue, more } = useMemo(() => {
    if (!listsReviews) return { back: null, queue: [], more: null };
    const endless = endlessToday(store, today);
    const away = daysAway(save, today, endless.dates);
    const back = away !== null && away >= COMEBACK_DAYS ? { daysAway: away, next: LEVELS[firstUnfinished(LEVELS, save)]! } : null;
    const open = openLevels(save);
    return {
      back,
      queue: reviewQueue(save, open, levelById, today, back, undefined, endless.went),
      more: oneMore(save, open, levelById, today, back, endless.went),
    };
  }, [listsReviews, save, today, store]);

  // What the path saw left out lately, for endless practice to ask more (stage 135).
  const onEndless = screen.name === 'endless';
  const endlessWeak = useMemo(() => (onEndless ? missedForEndless(missedLately(save, levelById, today)) : undefined), [onEndless, save, today]);

  // The second texts for reviews load when one is played. Without them the review uses the level that teaches the command.
  const secondId = (screen.name === 'play' || screen.name === 'result') && screen.mode?.kind === 'review' && freshOf(screen.levelId) ? screen.levelId : null;
  const [second, setSecond] = useState<Level>();
  const loadingSecond = secondId !== null && second?.id !== secondId;
  useEffect(() => {
    if (!loadingSecond) return;
    let here = true;
    import('./levels/fresh').then(
      (m) => here && setSecond(m.FRESH.find((l) => l.id === secondId)),
      () => here && go({ name: 'play', levelId: freshOf(secondId)!, attempt: 0, ...('mode' in screen && screen.mode ? { mode: screen.mode } : {}) }, 'replace'),
    );
    return () => {
      here = false;
    };
  }, [loadingSecond, secondId]);

  let body: React.ReactNode = null;
  let isHome = false;
  const found = screen.name === 'play' || screen.name === 'result' ? (practiceLevel ?? findLevel(screen.levelId) ?? (secondId ? second : undefined)) : undefined;
  // An address for a level that does not exist, or one that is still locked, goes home.
  const mainIndex = found ? LEVELS.indexOf(found) : -1;
  // The daily shortest opens after chapter 4, for today (and yesterday, for a play across midnight).
  const golfDay = found ? golfDate(found.id) : null;
  const golfClosed = golfDay !== null && (!isPast(LEVELS, GOLF_AFTER, save) || (golfDay !== today && golfDay !== addDays(today, -1)));
  // Daily puzzles, real tasks and kata open with their level too, and tomorrow's daily is not out yet.
  const extraClosed = !!found && mainIndex < 0 && !practiceLevel && !extraOpen(found, save);
  const inFuture = (screen.name === 'play' || screen.name === 'result') && screen.mode?.kind === 'daily' && screen.mode.date > utcDate(new Date());
  const badAddress =
    !loadingSecond &&
    (screen.name === 'play' || screen.name === 'result') &&
    (!found ||
      extraClosed ||
      inFuture || (mainIndex >= 0 && !isUnlocked(LEVELS, mainIndex, save)) || (practiceLevel && isNewcomer(save)) || golfClosed);
  // Without a server there is no leaderboard.
  const noBoard = screen.name === 'leaderboard' && !cloud.enabled;
  // Whoever followed a link to a locked level hears why they are at home (stage 146).
  const [lockedLink, setLockedLink] = useState(-1);
  useEffect(() => {
    if (badAddress) setLockedLink(mainIndex);
    else if (screen.name !== 'select') setLockedLink(-1);
    if (badAddress || noBoard) go({ name: 'select' }, 'replace');
  }, [badAddress, noBoard, go, mainIndex, screen.name]);
  const level = badAddress || loadingSecond ? undefined : found;
  // Reviews from memory do not say which command they are about.
  const memoryOf = screen.name === 'play' && screen.mode?.kind === 'review' && screen.mode.blind ? screen.mode.command : null;
  const title = pageTitle(screen, level && memoryOf && level.newCommands.length > 0 ? { ...level, title: { en: strings.review.memoryLevel } } : level);
  useEffect(() => {
    document.title = title;
  }, [title]);
  // Anonymous stats: each start of a main level from the level list (a retry is a new start).
  const statLevel = screen.name === 'play' && !screen.mode && level && mainIndex >= 0 ? level : null;
  const statAttempt = screen.name === 'play' ? screen.attempt : -1;
  useEffect(() => {
    if (statLevel) stat({ level: statLevel.id, version: statLevel.version, kind: 'start' });
  }, [statLevel, statAttempt, stat]);
  if (screen.name === 'profile') {
    body = (
      <ProfilePage
        tab={screen.tab}
        go={go}
        save={save}
        onPlay={(id) => play(id)}
        today={today}
        look={look}
        settings={settings}
        cloud={cloud}
        onSettings={updateSettings}
        onTextSize={setTextSize}
        onLanguage={setLanguage}
        onStats={answerStats}
        onReset={() => {
          // The time tells every other device and tab to drop what was played before it.
          // Always later than the last reset, or that one would win when this clock is slow, and take what is played from now on.
          const last = saveRef.current.reset?.at;
          const at = new Date(Math.max(Date.now(), last ? Date.parse(last) + 1 || 0 : 0)).toISOString();
          try {
            // Other tabs start again with the empty save. By the time alone they could keep plays, when this clock is slow.
            store?.setItem(SWAP_KEY, at);
          } catch {
            // Then they go by the time.
          }
          try {
            resetEndless(store, at);
            store?.setItem(WINDOWS_KEY, JSON.stringify(emptyWindows()));
          } catch {
            // Blocked storage holds nothing to delete.
          }
          const saved = grow({ ...emptySave(), reset: { at, by: cloud.account?.username ?? '' } }, today);
          commit(saved);
          cloud.sync();
        }}
        onBack={toSelect}
      />
    );
  } else if (screen.name === 'endless') {
    body = <EndlessScreen store={store} today={today} describe={endlessText} onExit={toSelect} learned={learnedSoFar(LEVELS, save)} weak={endlessWeak} dailyOpen={isPast(LEVELS, DAILY_SET_AFTER, save)} {...(screen.daily ? { daily: screen.daily } : {})} {...(screen.chapter !== undefined ? { drill: { chapter: screen.chapter, ...drillOf(LEVELS.filter((l) => l.chapter === screen.chapter).flatMap((l) => l.newCommands.map((c) => c.keys))) }, onDrillEnd: () => go({ name: 'endless' }, 'replace') } : {})} onDaily={(daily) => go(daily ? { name: 'endless', daily } : { name: 'endless' }, 'replace')} {...(screen.own ? { own: true } : {})} onOwn={() => go({ name: 'endless', own: true }, 'push')} onOwnEnd={() => go({ name: 'endless' }, 'replace')} />;
  } else if (screen.name === 'dusk') {
    body = (
      <DuskScreen
        store={store}
        today={today}
        describe={endlessText}
        learned={learnedSoFar(LEVELS, save)}
        onExit={toSelect}
        {...(settings.terminal ? {} : { monk: (pose, scale) => <Monk pose={pose} gi={look.gi} belt={rankInfo.belt} scale={scale} label="" /> })}
      />
    );
  } else if (screen.name === 'windows') {
    body = <WindowsScreen store={store} onExit={toSelect} />;
  } else if (screen.name === 'chapters') {
    body = (
      <ChaptersPage
        save={save}
        onPlay={(id) => play(id)}
        onStart={(chapter) => {
          commit(grow({ ...saveRef.current, start: { chapter, at: new Date().toISOString() } }, today));
          cloud.sync();
        }}
        go={go}
        onBack={toSelect}
      />
    );
  } else if (screen.name === 'realVim') {
    body = <RealVimPage save={save} onBack={toSelect} />;
  } else if (screen.name === 'leaderboard' && !noBoard) {
    body = <LeaderboardScreen cloud={cloud} go={go} levels={LEVELS} levelId={screen.levelId} save={save} onGolf={() => play(golfForDate(today).id, { kind: 'golf', date: today })} />;
  } else if (loadingSecond) {
    body = null;
  } else if (!level) {
    isHome = true;
    const comeback = back !== null && !settledIn(LEVELS, save, today);
    body = (
      <LevelSelect
        levels={LEVELS}
        save={save}
        onPlay={(id) => play(id)}
        {...(settings.terminal ? {} : { monk: <Monk gi={look.gi} belt={rankInfo.belt} scale={3} label={strings.growth.monkLabel(rank, strings.growth.belts[rankInfo.belt] ?? rankInfo.belt)} /> })}
        soFar={isNewcomer(save) ? undefined : <SoFar save={save} />}
        lead={
          <ContinueBar
            save={save}
            today={today}
            onPlay={play}
            onRealVim={() => go({ name: 'realVim' })}
            comeback={comeback}
            noKeys={noKeys}
            keyboardNote={
              <KeyboardNote progress={isNewcomer(save) || !cloud.enabled ? undefined : cloud.account ? strings.touch.progressAccount : strings.touch.progressHere}>
                <p className="small">{strings.touch.here}</p>
                <div className="actions">
                  <PageLink to={{ name: 'chapters' }} go={go} current={false} testId="note-chapters" className="btn">
                    {strings.chaptersPage.link}
                  </PageLink>
                  <PageLink to={{ name: 'realVim' }} go={go} current={false} testId="note-real-vim" className="btn">
                    {strings.realVim.link}
                  </PageLink>
                </div>
              </KeyboardNote>
            }
            {...(queue[0] ? { warmUp: queue[0], warmUps: queue.length } : {})}
          />
        }
        side={isNewcomer(save) ? <Intro onEndless={toEndless} onChapters={() => go({ name: 'chapters' }, 'push')} {...(cloud.enabled && !cloud.account ? { onSignIn: () => go({ name: 'profile', tab: 'settings' }, 'push') } : {})} /> :
            <Home save={save} today={today} now={now} queue={queue} more={more} comeback={comeback && !!queue[0]} onPlay={play} dailySet={{ kpm: endlessToday(store, today).dailySet ?? null, onPlay: () => go({ name: 'endless', daily: { date: today } }, 'push') }} />
        }
        practice={<PracticePanel save={save} today={today} onPlay={play} onSandbox={() => play(sandboxId(0))} onEndless={toEndless} onDusk={() => go({ name: 'dusk' }, 'push')} onWindows={toWindows} endless={endlessToday(store, today)} />}
        sideLabel={isNewcomer(save) ? strings.intro.sideLabel : strings.select.sideLabel}
        chaptersLink={(later) => <ChaptersLink go={go} later={later} />}
        bottom={
          isNewcomer(save) ? undefined : (
            <>
              <Tasks save={save} onPlay={play} />
              <RealVimLink go={go} />
            </>
          )
        }
      />
    );
  } else if (screen.name === 'play') {
    const mode = screen.mode;
    const finishPlay = (raw: PlayRecord, whole: Level) => {
      const r = withMode(raw, mode);
      const before = saveRef.current;
      const { save: played, known } = saveFinishedPlay(before, whole, r);
      const next = grow(applyReview(played, r, new Date(), levelById), todayNow());
      commit(next);
      cloud.sync();
      if (!mode && mainIndex >= 0) stat({ level: level.id, version: level.version, kind: 'finish', keys: r.totalKeys, stars: r.stars, hint: r.hintsUsed > 0 });
      return { r, before, next, known };
    };
    const hasBoard = cloud.enabled && (mainIndex >= 0 || mode?.kind === 'golf');
    body = (
      <PlayPage
        key={`${level.id}:${screen.attempt}`}
        level={level}
        memoryOf={memoryOf}
        levelLabel={practiceIndex === null ? modeLabel(level, mode, today) : ''}
        {...(practiceIndex === null ? {} : { onAnotherText: () => play(sandboxId(practiceIndex + 1)) })}
        onComplete={(raw, whole) => {
          const { r, before, next, known } = finishPlay(raw, whole);
          const growth = growthChange(before, next, LEVELS, TASKS);
          const earned = newAchievements(before, next);
          const quests = next.growth.quests.filter((q) => !before.growth.quests.includes(q));
          // Only against this version of the level: an older one may have needed other keys.
          const old = before.best[level.id];
          const improvedFrom = old && old.levelVersion === level.version && r.totalKeys < old.keys ? old.keys : undefined;
          const chapterDone = mode ? null : chapterJustDone(LEVELS, level, before, TASKS);
          const invite = !mode && inviteToEndless(LEVELS, level, before, endlessRounds(store));
          const { again } = answerOf(r, old, before.records);
          go({ name: 'result', levelId: level.id, record: r, known, ...(again ? { again } : {}), growth, earned, quests, ...(chapterDone ? { chapterDone } : {}), ...(invite ? { invite } : {}), ...(improvedFrom === undefined ? {} : { improvedFrom }), ...(mode ? { mode } : {}) }, 'replace');
        }}
        onAbandon={(r, whole) => {
          // Left in the moment between the last key and the result screen: a finish like any other.
          if (r.completed) {
            finishPlay(r, whole);
            return;
          }
          commit(addRecord(saveRef.current, withMode(r, mode)));
          if (!mode && mainIndex >= 0) stat({ level: level.id, version: level.version, kind: 'quit' });
        }}
        onRestart={() => play(level.id, mode)}
        onExit={toSelect}
        cloud={cloud}
        go={go}
        save={save}
        hasBoard={hasBoard}
        {...(settings.terminal ? {} : { monk: { gi: look.gi, belt: rankInfo.belt, label: strings.growth.monkLabel(rank, strings.growth.belts[rankInfo.belt] ?? rankInfo.belt) } })}
        ghostOn={settings.ghost}
        onGhost={(ghost) => updateSettings({ ghost })}
        {...(mode?.kind === 'review' && !mode.blind && !teaches(level, mode.command) ? { reminder: strings.review.reminder(mode.command, commandText(mode.command)) } : {})}
      />
    );
  } else if (screen.name === 'result') {
    const mode = screen.mode;
    const next = mode ? undefined : nextLevel(level.id);
    const kataSet = mode?.kind === 'kata' ? (mode.set as KataSetId) : undefined;
    const nextKata = kataSet ? () => play(`kata-${kataSet}-${newKataSeed(kataSet, kataFromId(level.id)?.seed)}`, mode) : undefined;
    // After a real task, the next one still to do; after the last level too, where the tasks are what is left.
    const toDo = mode?.kind === 'task' || (!mode && !next) ? tasksToDo(save) : [];
    const taskIndex = TASKS.findIndex((l) => l.id === level.id);
    const nextTask = toDo.find((l) => TASKS.findIndex((x) => x.id === l.id) > taskIndex) ?? toDo[0];
    // After a review, the next one of today; after the last, home, where the way on is.
    const nextReview = mode?.kind === 'review' ? queue[0] : undefined;
    // After today's puzzle, the next thing the home screen would suggest.
    const nextToday = mode?.kind === 'daily' && mode.date === today ? nextOfToday(save, today, queue) : null;
    body = (
      <ResultPage
        screen={screen}
        level={level}
        save={save}
        settings={settings}
        look={look}
        cloud={cloud}
        go={go}
        hasBoard={cloud.enabled && (mainIndex >= 0 || mode?.kind === 'golf')}
        learned={coachSet(level, save)}
        topic={topicCommands(LEVELS, level)}
        hasNext={!!mode || !!next || !!nextTask}
        {...(nextKata ? { nextLabel: strings.kata.next } : nextTask ? { nextLabel: strings.result.nextTask } : nextReview ? { nextLabel: nextReview.blind ? strings.review.nextMemory : strings.review.next(nextReview.command) } : nextToday ? { nextLabel: nextToday.label } : mode ? { nextLabel: strings.result.home } : next ? { nextLabel: strings.result.next(loc(next.title)) } : {})}
        reviewsLeft={queue.length}
        {...(more ? { onMoreReview: () => play(more.levelId, reviewMode(more)) } : {})}
        onStats={answerStats}
        onEndless={toEndless}
        onTask={(id) => play(id, { kind: 'task' })}
        onDrill={(chapter) => go({ name: 'endless', chapter }, 'push')}
        onRetry={() => play(level.id, mode)}
        onNext={() => (nextKata ? nextKata() : nextTask ? play(nextTask.id, { kind: 'task' }) : nextReview ? play(nextReview.levelId, reviewMode(nextReview)) : nextToday ? play(nextToday.levelId, nextToday.mode) : mode ? toSelect() : next && play(next.id))}
        onLevels={toSelect}
      />
    );
  }

  return (
    <div className="app">
      {!isHome && <Horizon land={level ? Math.min(2, Math.floor(level.chapter / 11)) : 0} />}
      <header className="app-header">
        <span className="logo" aria-hidden="true">
          &gt;_
        </span>
        <span className="app-title">{strings.appTitle}</span>
        {(screen.name === 'play' || screen.name === 'result' || screen.name === 'endless' || screen.name === 'dusk' || screen.name === 'windows') && <SoundButton />}
        <NavBar current={screen.name} go={go} account={cloud.enabled ? (cloud.account?.username ?? null) : undefined} signInAgain={cloud.enabled && !cloud.account && cloud.last?.expired === true} />
      </header>
      {(screen.name === 'play' || screen.name === 'endless' || screen.name === 'dusk' || screen.name === 'windows') && (
        <KeyboardNote key={pathOf(screen)} hold vs={screen.name === 'endless' ? screen.daily?.vs : undefined} />
      )}
      {!storageOk && (
        <p className="notice" role="note">
          ⓘ {strings.storageNotice}
        </p>
      )}
      {screen.name === 'select' && lockedLink >= 0 && (
        <p className="notice" role="status" data-testid="link-locked">
          ⓘ {strings.home.linkLocked(lockedLink + 1, loc(LEVELS[lockedLink]!.title))}{' '}
          <PageLink to={{ name: 'chapters' }} go={go} current={false} testId="link-chapters" className="btn small">
            {strings.chaptersPage.link}
          </PageLink>
        </p>
      )}
      <ErrorBoundary onHome={toSelect} page={screen.name === 'profile' ? `profile-${screen.tab}` : screen.name}>
        <Suspense fallback={<p className="dim waiting" role="status">{strings.loading}</p>}>{body}<PageFocus key={pathOf(screen)} /></Suspense>
      </ErrorBoundary>
    </div>
  );
}
