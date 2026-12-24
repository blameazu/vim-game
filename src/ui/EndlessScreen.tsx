import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Level } from '../core/types';
import { textEquals } from '../core/goals';
import { lineDiff } from '../core/diff';
import { editAllowed, makeEditRound, type EditSkill } from '../core/endlessEdit';
import type { KeyValueStore } from '../core/storage';
import { CommandGate } from '../core/commands';
import { isTouchOnly, needsKeyboard } from '../core/device';
import { classifyKeyEvent, IS_MAC } from '../core/keys';
import { adviseForeign, adviseRefused, movesCaret, type AdviceContext } from '../core/keyAdvice';
import { pageStrings } from '../i18n/pages';
import { chapterOf } from './chapterOf';
import { rng, KATA_TEXTS } from '../levels/kata';
import { LONG_TEXTS, MORE_TEXTS } from '../levels/endlessTexts';
import { SCREEN_ROWS } from '../core/motions';
import type { Key } from '../core/types';
import {
  DAILY_GOAL,
  needsLongText,
  ROUNDS_PER_TEXT,
  SPRINT_SECONDS,
  STORAGE_KEY,
  accuracyOf,
  addRound,
  addSession,
  addToSession,
  dayStreak,
  emptySession,
  kpmOf,
  ladderOf,
  openEdits,
  makeRound,
  openCommands,
  pickFocus,
  LENGTH_BANDS,
  SET_ROUNDS,
  adjustDifficulty,
  finishSet,
  masteryOf,
  mastery,
  msTargetOf,
  setStats,
  startDifficulty,
  type SetSummary,
  celebratePace,
  paceToday,
  recentDays,
  weekTrend,
  retryFocus,
  settled,
  skillView,
  summarize,
  type EndlessData,
  type EndlessModeName,
  type Round,
  type Track,
  type SessionStats,
} from '../core/endless';
import { SYNC_KEY, loadEndless } from '../core/endlessSync';
import { ownAfter } from '../core/endlessMerge';
import { VimEditor, type KeyDecision } from '../editor/VimEditor';
import type { Engine } from '../editor/engine';
import { strings } from '../i18n';
import { CodeText } from './CodeText';
import { sfx } from './sound';
import { refused } from '../editor/effects';
import { useTyping } from './useTyping';
import { ShareBox } from './ShareBox';
import { ReportProblem } from './ReportProblem';
import { siteUrl } from './useRouter';
import { DAILY_MOVES, DAILY_ROUNDS, clock, dailyRound, dailyShareText, recordDaily, type DailySetResult } from '../core/endlessDaily';
import { PRACTICE_ROUNDS, measure, setAdvice, timingOf, type PaceKind, type RoundTiming, type SetAdvice } from '../core/endlessPace';
import { prefetch } from './prefetch';
import type { PrefetchJob } from '../core/endlessWorker';
import { FINDS, MOTIONS } from '../core/solver';
import { spots } from '../core/endlessReach';
import { applyMotion, initialCursor, type MotionCommand, type MotionName } from '../core/motions';
import '../styles/06-endless.css';

const t = strings.endless;
const tg = strings.game;
const ta = pageStrings.advice;

/** A round longer than this (the player walked away) counts as this long. */
const MAX_ROUND_MS = 20_000;
/** After a sprint, keys do nothing for this long. */
const SCORE_PAUSE_MS = 800;
/** How full the closing sound of a set is, like the stars of a level. */
const starsOf = (accuracy: number): number => (accuracy >= 0.95 ? 3 : accuracy >= 0.75 ? 2 : 1);

/** Short texts: the kata texts and more (stage 51), so a long session rarely sees one again. */
const TEXTS = [...KATA_TEXTS, ...MORE_TEXTS];
/** Where a round on a new text starts: its first non-blank character. */
const firstSpot = (text: readonly string[]) => text.flatMap((l, line) => (l.trim() ? [{ line, ch: l.search(/\S/) }] : []))[0] ?? { line: 0, ch: 0 };

const keepFocus = (e: React.MouseEvent) => e.preventDefault();

/** What a problem report names as the level: endless practice, with the last round in `shown`. */
const REPORT_LEVEL: Level = { kind: 'move', id: 'endless', version: 1, chapter: 0, title: { en: 'Endless practice', 'zh-TW': '無限練習' }, intro: [], newCommands: [], text: [], start: { line: 0, ch: 0 }, goals: [], allowed: [], recommended: { keys: [], reason: { en: '' } }, best: { keys: [], proven: true }, hints: [{ en: '' }, { en: '' }] };

/** The last round as a report shows it, on one line: the move, start, goal, shortest path and the text (lines split by |). */
const shownOf = (r: Round) =>
  `last round: ${r.target ? 'edit' : 'move'} ${r.focus}, start ${r.start.line + 1}:${r.start.ch + 1}${r.target ? '' : `, target ${r.goal.line + 1}:${r.goal.ch + 1}`}, shortest \`${r.best.join('')}\`, text \`${r.text.join(' | ')}\`${r.target ? `, to make \`${r.target.join(' | ')}\`` : ''}`;

export interface EndlessScreenProps {
  store: KeyValueStore | null;
  today: string;
  /** What a command does, in the player's language. */
  describe: (command: string) => string;
  onExit: () => void;
  /** Opened on a daily set (stage 54): its UTC date and, from a friend's link, their speed. */
  daily?: { date: string; vs?: number };
  /** The daily set started or ended here: the address follows. */
  onDaily?: (daily: { date: string; vs?: number } | null) => void;
  /** Practice a chapter's commands (stage 65): its moves and edits, open here or not. */
  drill?: { chapter: number; moves: string[]; edits: EditSkill[] };
  /** The drill was stopped: back to plain endless practice. */
  onDrillEnd?: () => void;
}

/** Endless, the 60 s sprint, or the daily set. */
type Mode = EndlessModeName | 'daily';

interface DailyEnd {
  date: string;
  result: DailySetResult;
  marks: boolean[];
  before: DailySetResult | null;
  better: boolean;
  vs?: number;
}

interface Playing {
  round: Round;
  /** Counts rounds on the current text. */
  onText: number;
  /** Which texts the round is on: long ones (more than a screen) for half-screen moves. */
  long: boolean;
  textIndex: number;
  /** Remounts the editor. */
  id: number;
  shownAt: number;
}

interface Feedback {
  edit: boolean;
  used: number;
  best: string;
  bestLength: number;
  /** The move the next round asks for because this one missed it. */
  retry: string | null;
  /** A practice round after the set's advice (stage 70): its number, the set's, and rounds left. */
  practice?: { kind: PaceKind; now: number; before: number; left: number };
}

/** Practice after the set's advice: what it is about, the set's number, rounds left. */
interface Practice {
  kind: PaceKind;
  before: number;
  left: number;
}

const label = (c: string) => (c === 'count' ? '1-9' : c);

export function EndlessScreen({ store, today, describe, onExit, daily: dailyProp, onDaily, drill: drillProp, onDrillEnd }: EndlessScreenProps) {
  const typing = useTyping();
  const random = useMemo(() => rng((Date.now() ^ (Math.random() * 2 ** 31)) >>> 0), []);
  // `all` is this device's practice (`own`) and the player's other devices' together: what is shown and played on.
  const [atStart] = useState(() => loadEndless(store));
  const practice = useRef(atStart);
  const [data, setDataState] = useState<EndlessData>(atStart.all);
  const dataRef = useRef(data);
  const [storeOk, setStoreOk] = useState(store !== null);
  /** The browser had no room for the last round: what is stored is older than what this tab has. */
  const unsaved = useRef(false);
  const setData = useCallback(
    (next: EndlessData) => {
      const { own, all } = practice.current;
      practice.current = { own: ownAfter(own, all, next), all: next };
      dataRef.current = next;
      setDataState(next);
      try {
        store?.setItem(STORAGE_KEY, JSON.stringify(practice.current.own));
        unsaved.current = false;
        setStoreOk(store !== null);
      } catch {
        unsaved.current = true;
        setStoreOk(false);
      }
    },
    [store],
  );

  /** The latest saved data: another tab may have saved since its storage event reached this one. */
  const latest = useCallback((): EndlessData => {
    if (unsaved.current) return dataRef.current;
    try {
      if (store?.getItem(STORAGE_KEY)) {
        practice.current = loadEndless(store);
        dataRef.current = practice.current.all;
      }
    } catch {
      // Keep what this tab has.
    }
    return dataRef.current;
  }, [store]);

  // Another tab saved rounds: go on from there. Every change here is saved at once, so nothing is lost.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY && e.key !== SYNC_KEY) return;
      practice.current = loadEndless(store);
      dataRef.current = practice.current.all;
      setDataState(dataRef.current);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [store]);

  const [mode, setMode] = useState<Mode>(dailyProp ? 'daily' : 'endless');
  // The daily set being played: its date, a friend's speed, and each finished round (shortest or not).
  // A set from a date to come is today's (it would only spoil tomorrow).
  const dailyRef = useRef<{ date: string; vs?: number; marks: boolean[] } | null>(dailyProp ? { ...dailyProp, date: dailyProp.date > today ? today : dailyProp.date, marks: [] } : null);
  const [dailyEnd, setDailyEnd] = useState<DailyEnd | null>(null);
  // A chapter drill: rounds ask only for its commands, which are allowed even if not open here yet.
  const [drill, setDrill] = useState(drillProp && !dailyProp && (drillProp.moves.length > 0 || drillProp.edits.length > 0) ? drillProp : null);
  const drillRef = useRef(drill);
  drillRef.current = drill;
  const movesOf = (d: EndlessData) => (drillRef.current ? [...new Set([...openCommands(d), ...drillRef.current.moves])] : openCommands(d));
  const editsOf = (d: EndlessData): EditSkill[] => (drillRef.current ? [...new Set([...openEdits(d), ...drillRef.current.edits])] : openEdits(d));
  const [track, setTrack] = useState<Track>(drill && drill.moves.length === 0 ? 'edit' : 'move');
  const trackRef = useRef(track);
  trackRef.current = track;
  // A move the player chose to practice: every round asks for it until unpinned.
  const [pinned, setPinned] = useState<string | null>(null);
  const pinnedRef = useRef(pinned);
  pinnedRef.current = pinned;
  // A move the last round missed: the next round asks for it once.
  const retryRef = useRef<string | null>(null);
  // The move the current round asks for again, so a second miss does not ask a third time.
  const retriedRef = useRef<string | null>(null);
  // Rounds that practice the set's speed advice (stage 70).
  const practiceRef = useRef<Practice | null>(null);
  const [practicing, setPracticing] = useState<PaceKind | null>(null);
  // How long the rounds are: up after perfect rounds, down after a longer one (stage 51).
  const difficultyRef = useRef(startDifficulty());
  const [session, setSessionState] = useState<SessionStats>(emptySession);
  const sessionRef = useRef(session);
  const setSession = (s: SessionStats) => {
    sessionRef.current = s;
    setSessionState(s);
  };

  /** An edit round for the weakest edit move (another open one if no text suits it). */
  const newEditPlaying = useCallback(
    (prev: Playing | null, d: EndlessData, retry: EditSkill | null): Playing => {
      const pin = pinnedRef.current as EditSkill | null;
      const edits = editsOf(d);
      const among = drillRef.current?.edits;
      const first = pin && edits.includes(pin) ? pin : retry && edits.includes(retry) ? retry : (pickFocus(d, random, 'edit', today, among) as EditSkill);
      const order = [first, ...(among && among.length > 0 ? among : edits).filter((e) => e !== first), ...edits.filter((e) => e !== first && !among?.includes(e))];
      for (const focus of order) {
        const r = makeEditRound(TEXTS, focus, edits, movesOf(d), random);
        if (!r) continue;
        const round: Round = { text: r.text, start: r.start, goal: r.at, target: r.target, best: r.best, uses: [r.skill], focus };
        return { round, onText: 0, long: false, textIndex: 0, id: (prev?.id ?? 0) + 1, shownAt: performance.now() };
      }
      // Every text suits x; this is not reached.
      throw new Error('no edit round');
    },
    [random, today],
  );

  const newPlaying = useCallback(
    (prev: Playing | null, opts: { skip?: boolean; retry?: string | null } = {}): Playing => {
      const d = dataRef.current;
      const retry = opts.retry ?? null;
      const daily = dailyRef.current;
      if (daily) return { round: dailyRound(daily.date, daily.marks.length), onText: 0, long: false, textIndex: 0, id: (prev?.id ?? 0) + 1, shownAt: performance.now() };
      if (trackRef.current === 'edit') return newEditPlaying(prev, d, retry as EditSkill | null);
      const pin = pinnedRef.current;
      const moves = movesOf(d);
      const practice = practiceRef.current;
      // Practicing the keys themselves: a move the player knows best, so only speed matters.
      const known = practice?.kind === 'keys' ? Object.entries(masteryOf(d, 'move')).sort((a, b) => b[1] - a[1])[0]?.[0] : undefined;
      const focus = pin && moves.includes(pin) ? pin : known && moves.includes(known) ? known : retry && moves.includes(retry) ? retry : pickFocus(d, random, 'move', today, drillRef.current?.moves);
      // Half-screen moves need a text longer than the window; other moves stay on the long text until it changes anyway.
      const long = needsLongText(focus, moves) || (!!prev?.long && !prev.round.target && prev.onText + 1 < ROUNDS_PER_TEXT);
      const texts = long ? LONG_TEXTS : TEXTS;
      const changeText = !prev || prev.long !== long || !!prev.round.target || prev.onText + 1 >= ROUNDS_PER_TEXT;
      let textIndex = prev && !changeText ? prev.textIndex : Math.floor(random() * texts.length);
      if (changeText && prev && prev.long === long && textIndex === prev.textIndex) textIndex = (textIndex + 1) % texts.length;
      const text = texts[textIndex]!;
      // The cursor stays where the last round ended, unless the text changed or the round was skipped.
      const start = prev && !changeText && !opts.skip ? prev.round.goal : firstSpot(text);
      // Practicing the first look: short rounds; the stops in a path: long ones.
      const band = LENGTH_BANDS[practice?.kind === 'think' ? 0 : practice?.kind === 'pause' ? LENGTH_BANDS.length - 1 : difficultyRef.current.level];
      const round = makeRound(text, start, moves, focus, random, 5, band) ?? makeRound(text, { line: 0, ch: 0 }, moves, focus, random)!;
      return { round, onText: changeText ? 0 : prev!.onText + 1, long, textIndex, id: (prev?.id ?? 0) + 1, shownAt: performance.now() };
    },
    [random, today, newEditPlaying],
  );

  const [playing, setPlaying] = useState<Playing>(() => newPlaying(null));
  // The keys of this round, for what it missed.
  const roundKeysRef = useRef<Key[]>([]);
  // When each of those keys was pressed, ms after the round appeared; and the set's rounds so far (stage 70).
  // Only in memory: never stored or sent.
  const roundTimesRef = useRef<number[]>([]);
  const setTimingsRef = useRef<RoundTiming[]>([]);
  // The last finished round and its keys, for a problem report (stage 65).
  const [lastRound, setLastRound] = useState<{ round: Round; keys: Key[] } | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [opened, setOpened] = useState<string | null>(null);
  // Today's pace goal, when it was just beaten.
  const [paceBeat, setPaceBeat] = useState<number | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  // Counts blocked keys, so a repeated message moves again.
  const [bump, setBump] = useState(0);
  const [focused, setFocused] = useState(true);
  const [keyCount, setKeyCount] = useState(0);
  const keysRef = useRef(0);
  const doneRef = useRef(false);

  // Sprint clock: starts on the first key, ends the sprint at zero.
  const [sprintStart, setSprintStart] = useState<number | null>(null);
  const [now, setNow] = useState(() => performance.now());
  const [sprintEnd, setSprintEnd] = useState<{ kpm: number; rounds: number; acc: number; streak: number; best: boolean } | null>(null);
  // Sets in endless mode: where the set began, and its summary once it ends.
  const setStartRef = useRef<{ stats: SessionStats; mastery: Record<string, number> }>({ stats: emptySession(), mastery: masteryOf(dataRef.current, 'move') });
  const [setEnd, setSetEnd] = useState<(SetSummary & { advice: SetAdvice }) | null>(null);
  const beginSet = useCallback((t: Track) => {
    setStartRef.current = { stats: sessionRef.current, mastery: masteryOf(dataRef.current, t) };
    setTimingsRef.current = [];
  }, []);
  const ended = sprintEnd !== null || setEnd !== null || dailyEnd !== null;
  const sprintLeft = sprintStart === null ? SPRINT_SECONDS : Math.max(0, SPRINT_SECONDS - Math.floor((now - sprintStart) / 1000));

  const level: Level = useMemo(() => {
    const r = playing.round;
    const d = dataRef.current;
    const base = {
      id: `endless-${playing.id}`,
      version: 1,
      chapter: 0,
      title: { en: t.title },
      intro: [],
      newCommands: [],
      text: [...r.text],
      start: r.start,
      scroll: r.text.length > SCREEN_ROWS,
      allowed: r.target ? editAllowed(editsOf(d), movesOf(d)) : dailyRef.current ? [...DAILY_MOVES] : movesOf(d),
      recommended: { keys: r.best, reason: { en: '' } },
      best: { keys: r.best, proven: true },
      hints: [{ en: '' }, { en: '' }] as [{ en: string }, { en: string }],
    };
    return r.target ? { ...base, kind: 'edit', target: [...r.target] } : { ...base, kind: 'move', goals: [r.goal] };
  }, [playing]);
  const gate = useMemo(() => new CommandGate(level.allowed), [level]);
  const usesCtrl = useMemo(() => level.allowed.some((a) => a.startsWith('<C-')), [level]);

  // Store a session when it ends: switching mode, leaving, or the sprint clock running out.
  const endSession = useCallback(
    (m: EndlessModeName, ms?: number) => {
      const s = sessionRef.current;
      if (s.rounds > 0) setData(addSession(latest(), summarize(s, m, today, ms, trackRef.current)));
      setSession(emptySession());
    },
    [setData, latest, today],
  );
  const modeRef = useRef(mode);
  modeRef.current = mode;
  useEffect(() => () => {
    if (modeRef.current === 'endless') endSession('endless');
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const restart = useCallback(
    (skip = true) => {
      keysRef.current = 0;
      roundKeysRef.current = [];
      roundTimesRef.current = [];
      setKeyCount(0);
      doneRef.current = false;
      setHint(null);
      // Taken here, not in the updater (React may run an updater twice).
      const retry = retryRef.current;
      retryRef.current = null;
      setPlaying((p) => newPlaying(p, { skip, retry }));
    },
    [newPlaying],
  );

  const switchMode = (m: Mode, t: Track = track) => {
    // The daily set is movement only.
    if (m === 'daily') t = 'move';
    else if (mode === 'daily' && t !== track) m = 'endless';
    if (m === mode && t === track) return;
    if (mode === 'endless') endSession('endless');
    else setSession(emptySession());
    setMode(m);
    if ((m === 'daily') !== (mode === 'daily')) {
      dailyRef.current = m === 'daily' ? { date: today, marks: [] } : null;
      onDaily?.(m === 'daily' ? { date: today } : null);
    }
    setDailyEnd(null);
    setTrack(t);
    trackRef.current = t;
    if (t !== track) {
      setPinned(null);
      pinnedRef.current = null;
    }
    setSprintStart(null);
    setSprintEnd(null);
    setSetEnd(null);
    setFeedback(null);
    practiceRef.current = null;
    setPracticing(null);
    difficultyRef.current = startDifficulty();
    beginSet(t);
    restart(true);
  };

  useEffect(() => {
    if (mode !== 'sprint' || sprintStart === null || sprintEnd) return;
    const id = window.setInterval(() => setNow(performance.now()), 200);
    return () => window.clearInterval(id);
  }, [mode, sprintStart, sprintEnd]);

  useEffect(() => {
    if (mode !== 'sprint' || sprintStart === null || sprintEnd || sprintLeft > 0) return;
    const s = sessionRef.current;
    const kpm = kpmOf(s, SPRINT_SECONDS * 1000);
    const best = s.rounds > 0 && kpm > (trackRef.current === 'edit' ? dataRef.current.bestEditSprint : dataRef.current.bestSprint);
    setSprintEnd({ kpm, rounds: s.rounds, acc: Math.round(accuracyOf(s) * 100), streak: s.maxStreak, best });
    if (best) sfx.fanfare();
    else sfx.clear(starsOf(accuracyOf(s)));
    endSession('sprint', SPRINT_SECONDS * 1000);
  }, [mode, sprintStart, sprintEnd, sprintLeft, endSession]);

  /** The daily set from its first round again: the clock starts over. */
  const restartDaily = useCallback(() => {
    if (!dailyRef.current) return;
    dailyRef.current = { ...dailyRef.current, marks: [] };
    setDailyEnd(null);
    setSession(emptySession());
    setFeedback(null);
    restart(true);
  }, [restart]);

  const again = useCallback(() => {
    if (dailyRef.current) {
      restartDaily();
      return;
    }
    if (setEnd) {
      // The next set goes on from where the cursor is.
      setSetEnd(null);
      beginSet(trackRef.current);
      // The round waiting behind the summary starts its clock now.
      setPlaying((p) => ({ ...p, shownAt: performance.now() }));
      return;
    }
    setSprintEnd(null);
    setSprintStart(null);
    setFeedback(null);
    restart(true);
  }, [restart, setEnd, beginSet, restartDaily]);

  /** After a set's speed advice: a couple of rounds that train it, each saying how it went. */
  const startPractice = (kind: PaceKind, before: number) => {
    setSetEnd(null);
    beginSet(trackRef.current);
    practiceRef.current = { kind, before, left: PRACTICE_ROUNDS };
    setPracticing(kind);
    setFeedback(null);
    restart(true);
  };

  /** A new target. The one left behind ends the streak. */
  const skip = useCallback(() => {
    if (ended || dailyRef.current) again();
    else {
      setSession({ ...sessionRef.current, streak: 0 });
      restart(true);
    }
  }, [restart, again, ended]);

  // The sprint ends while the player is typing: those keys must not close the score at once.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setReady(false);
    if (!ended) return;
    const id = window.setTimeout(() => setReady(true), SCORE_PAUSE_MS);
    return () => window.clearTimeout(id);
  }, [ended]);
  const againButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (ready) againButton.current?.focus();
  }, [ready]);

  // F2: a new target. Enter after a sprint: go again. Holding the key does it once.
  // Listens as soon as the screen is drawn (layout effect): an ordinary effect runs later and loses a quick key.
  useLayoutEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'F2') {
        e.preventDefault();
        if (!e.repeat) skip();
      } else if (e.key === 'Enter' && ended) {
        e.preventDefault();
        if (ready && !e.repeat) again();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [skip, again, ended, ready]);

  /** Ends the round; returns the streak label that floats up from a target (×3), if any. */
  const finishRound = useCallback((): string | undefined => {
    if (doneRef.current) return undefined;
    doneRef.current = true;
    const round = playing.round;
    const keys = roundKeysRef.current;
    const result = { used: keysRef.current, keys, ms: Math.min(MAX_ROUND_MS, performance.now() - playing.shownAt) };
    const timing = timingOf(roundTimesRef.current);
    if (timing && modeRef.current === 'endless') setTimingsRef.current.push(timing);
    let practiced: Feedback['practice'];
    const practice = practiceRef.current;
    if (practice) {
      const now = timing ? measure(practice.kind, timing) : null;
      const left = practice.left - 1;
      practiceRef.current = left > 0 ? { ...practice, left } : null;
      if (left <= 0) setPracticing(null);
      if (now !== null) practiced = { kind: practice.kind, now: Math.round(now), before: practice.before, left };
    }
    setLastRound({ round, keys: [...keys] });
    const added = addRound(latest(), round, result, today);
    const newCmd = added.opened;
    // Today's pace goal: celebrated the first time it is beaten today.
    const paced = celebratePace(added.data, today, round.target ? 'edit' : 'move');
    let next = paced.data;
    if (paced.first) {
      sfx.fanfare();
      setPaceBeat(paceToday(next, today, round.target ? 'edit' : 'move').goal);
    }
    const nextSession = addToSession(sessionRef.current, round, result);
    setSession(nextSession);
    difficultyRef.current = adjustDifficulty(difficultyRef.current, result.used <= round.best.length);
    // The end of a set has its own sound, longer than a target's.
    let over = false;
    // The daily set: the round is marked; after the last one, its result is kept.
    const daily = dailyRef.current;
    if (daily) {
      const marks = [...daily.marks, result.used <= round.best.length];
      dailyRef.current = { ...daily, marks };
      if (marks.length >= DAILY_ROUNDS) {
        const r: DailySetResult = { kpm: kpmOf(nextSession), ms: Math.round(nextSession.ms), perfect: nextSession.perfect };
        const rec = recordDaily(next, daily.date, r);
        next = rec.data;
        setDailyEnd({ date: daily.date, result: r, marks, before: rec.before, better: rec.better, ...(daily.vs ? { vs: daily.vs } : {}) });
        if ((daily.vs && r.kpm > daily.vs) || (rec.before && rec.better)) sfx.fanfare();
        else sfx.clear(starsOf(accuracyOf(nextSession)));
        over = true;
      }
    }
    // A set ends in endless mode: a summary, and a new best set is kept.
    if (modeRef.current === 'endless') {
      const set = setStats(setStartRef.current.stats, nextSession);
      if (set.rounds >= SET_ROUNDS) {
        const t = round.target ? 'edit' : 'move';
        const done = finishSet(next, t, set, setStartRef.current.mastery);
        next = done.data;
        setSetEnd({ ...done.summary, advice: setAdvice(done.summary.accuracy, done.summary.weakest, setTimingsRef.current, t) });
        if (done.summary.record && done.summary.best > 0) sfx.fanfare();
        else sfx.clear(starsOf(done.summary.accuracy / 100));
        over = true;
      }
    }
    setData(next);
    // The note rises with the perfect streak.
    if (!over) sfx.hit(Math.max(0, nextSession.streak - 1));
    if (newCmd) sfx.fanfare();
    // Not when a move is pinned: the next round asks for that one anyway.
    const retry = pinnedRef.current || dailyRef.current ? null : retryFocus(round, keys, round.target ? editsOf(next) : movesOf(next), retriedRef.current);
    retriedRef.current = retry;
    retryRef.current = retry;
    setFeedback({ edit: !!round.target, used: result.used, best: round.best.join(''), bestLength: round.best.length, retry, ...(practiced ? { practice: practiced } : {}) });
    if (newCmd) setOpened(newCmd);
    restart(false);
    return nextSession.streak > 1 ? `×${nextSession.streak}` : undefined;
  }, [playing, today, setData, latest, restart]);

  // While this round is played, a helper does the searches the next one will likely need (stage 78):
  // from where this round ends, for each move from there (weakest first), and every text from its start.
  useEffect(() => {
    if (dailyRef.current) {
      prefetch([{ kind: 'daily', date: dailyRef.current.date, upto: DAILY_ROUNDS }]);
      return;
    }
    if (playing.round.target) return;
    const d = dataRef.current;
    const moves = movesOf(d);
    const { text, goal } = playing.round;
    const here: PrefetchJob[] = [{ kind: 'reach', job: { text, from: goal, allowed: moves } }];
    const weak = (c: string) => mastery(d.skills[c], msTargetOf(d, c)) - (c === pinnedRef.current ? 2 : 0);
    const tied = (first: MotionCommand): PrefetchJob[] => {
      const to = applyMotion(text, initialCursor(goal), first);
      return to.line !== goal.line || to.ch !== goal.ch ? [{ kind: 'reach', job: { text, from: goal, allowed: moves, first } }] : [];
    };
    const byWeak = [...moves].sort((a, b) => weak(a) - weak(b));
    // A move with no round from here is tried with the path that begins with it.
    for (const c of byWeak) if (MOTIONS.some((x) => x === c)) here.push(...tied({ motion: c as MotionName }));
    // f F t T try a few letters of the line: every letter, for the two weakest of them.
    const chars = [...new Set(text[goal.line] ?? '')];
    const finds = byWeak.filter((c) => FINDS.some((f) => f === c));
    const findJobs = (list: string[]) => list.flatMap((c) => chars.flatMap((char) => tied({ motion: c as MotionName, char })));
    const starts: PrefetchJob[] = [...TEXTS, ...LONG_TEXTS].map((t) => ({ kind: 'reach', job: { text: t, from: firstSpot(t), allowed: moves } }));
    // Other places on this text, where a move that does not suit this start is tried next.
    const others: PrefetchJob[] = spots(text).map((from) => ({ kind: 'reach', job: { text, from, allowed: moves } }));
    // The text changes after a few rounds: then a new text's start comes first.
    const soon = [...here, ...findJobs(finds.slice(0, 2))];
    const later = [...others, ...findJobs(finds.slice(2))];
    // With one or two cores the helper shares the player's core and slows typing: only the search from here
    // and the three weakest moves' paths from here, mostly done while the player looks at the new round.
    const light = (navigator.hardwareConcurrency || 4) <= 2;
    const change = playing.onText + 1 >= ROUNDS_PER_TEXT;
    prefetch(light ? here.slice(0, 4) : change ? [...starts, ...soon, ...later] : [...soon, ...starts, ...later]);
  }, [playing]); // eslint-disable-line react-hooks/exhaustive-deps

  // Edit rounds end when the text matches the target, back in Normal mode.
  const [lines, setLines] = useState<string[]>(() => [...playing.round.text]);
  useEffect(() => setLines([...playing.round.text]), [playing]);
  const playingRef = useRef(playing);
  playingRef.current = playing;
  const onState = useCallback(
    (current: string[], m: string) => {
      // A late report from the editor of a finished round (it reports after a timeout) is not this round's.
      if (playingRef.current.id !== playing.id) return;
      setLines(current);
      const target = playing.round.target;
      if (target && m === 'normal' && textEquals(current, target)) finishRound();
    },
    [playing, finishRound],
  );

  const refusedBefore = useRef<string | null>(null);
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
          // A key blocked here does not reach the window listener.
          e.preventDefault();
          if (!e.repeat) skip();
          return 'block';
        case 'hint': // there are no hints here
          e.preventDefault();
          return 'block';
        case 'ime':
          return block(needsKeyboard() ? tg.screenKeys : isTouchOnly() ? tg.imeTouch : tg.ime);
        case 'arrow':
          return block(foreign() ?? tg.noMoving);
        case 'modified':
          return block(foreign() ?? tg.modified, movesCaret(e, IS_MAC));
        case 'other':
          // The way out of the editor without a mouse: the browser moves the focus.
          if (c.name === 'Tab') return e.shiftKey ? block(null, false) : block(tg.tabKey);
          if (/^F\d+$/.test(c.name)) return block(null, false);
          return block(c.name === 'Dead' ? tg.deadKey : (foreign() ?? tg.blockedOther(c.name)));
        case 'ctrl':
        case 'key': {
          // Where no Ctrl command is open, the browser keeps its shortcuts (Ctrl-R reloads).
          if (c.kind === 'ctrl' && !usesCtrl) return block(foreign() ?? tg.modified, movesCaret(e, IS_MAC));
          if (doneRef.current || ended) return block(null);
          const waiting = gate.waiting;
          const r = gate.feed(c.key, m, engine.idle(), m === 'prompt' ? (engine.prompt() ?? undefined) : undefined);
          if (!r.ok) {
            const before = refusedBefore.current;
            refusedBefore.current = c.key;
            const advice = adviseRefused({ key: c.key, result: r, gate, waiting, caps: e.getModifierState('CapsLock'), before }, ctx);
            if (advice) return block(ta.key(advice));
            if (level.kind === 'edit' && m === 'normal' && engine.idle() && /^[A-Za-z0-9]$/.test(c.key) && (r.reason === 'notAllowed' || r.reason === 'unknown')) return block(tg.typeInNormal(c.key, 'i'));
            if (r.reason === 'insertKey') return block(tg.insertKey);
            if (r.reason === 'notAllowed') return block(tg.blocked(r.command, level.allowed.map(label)));
            return block(tg.unknown(c.key));
          }
          refusedBefore.current = null;
          if (m !== 'insert' && m !== 'prompt' && m !== 'confirm') engine.beforeNormalKey(c.key);
          if (mode === 'sprint' && sprintStart === null) {
            setSprintStart(performance.now());
            setNow(performance.now());
          }
          keysRef.current += 1;
          roundKeysRef.current.push(c.key);
          roundTimesRef.current.push(performance.now() - playingRef.current.shownAt);
          setKeyCount(keysRef.current);
          setHint(null);
          return 'pass';
        }
      }
    },
    [gate, level, usesCtrl, mode, sprintStart, ended, skip],
  );

  const s = session;
  const streakDays = dayStreak(data, today);
  const todayRounds = data.days[today] ?? 0;
  const pace = paceToday(data, today, track);
  const ladder = ladderOf(track);
  const open = track === 'move' ? openCommands(data) : openEdits(data);
  const bestSprint = track === 'edit' ? data.bestEditSprint : data.bestSprint;
  const isEdit = !!playing.round.target;
  const focusCmd = playing.round.focus;
  const focusUsed = playing.round.uses.includes(focusCmd);

  return (
    <main className="game endless" data-typing={typing} data-testid="endless" data-best={playing.round.best.join(' ')} data-start={`${playing.round.start.line},${playing.round.start.ch}`} data-goal={`${playing.round.goal.line},${playing.round.goal.ch}`} data-round={playing.id}>
      <header className="game-header">
        <button type="button" className="btn btn-quiet" onClick={onExit}>
          ← {t.back}
        </button>
        <h1 className="game-title">{t.title}</h1>
        <span className="header-actions">
          <span className="segmented" role="group" aria-label={t.trackLabel}>
            {(['move', 'edit'] as const).map((x) => (
              <button key={x} type="button" className="btn" aria-pressed={track === x} onMouseDown={keepFocus} onClick={() => switchMode(mode, x)} data-testid={`endless-track-${x}`}>
                {t.tracks[x]}
              </button>
            ))}
          </span>
          <span className="segmented" role="group" aria-label={t.modeLabel}>
            {(['endless', 'sprint', 'daily'] as const).map((m) => (
              <button key={m} type="button" className="btn" aria-pressed={mode === m} onMouseDown={keepFocus} onClick={() => switchMode(m)} data-testid={`endless-mode-${m}`}>
                {t.modes[m]}
              </button>
            ))}
          </span>
          <button type="button" className="btn" onMouseDown={keepFocus} onClick={skip} data-testid="endless-skip">
            {mode === 'daily' ? t.dailyRestart : t.skip}
          </button>
        </span>
      </header>

      <section className="endless-stats" aria-label={t.title} data-testid="endless-stats">
        <div className="stat" title={t.kpmHelp}>
          <strong data-testid="endless-kpm">{mode === 'sprint' && sprintStart !== null ? kpmOf(s, Math.max(1000, now - sprintStart)) : kpmOf(s)}</strong>
          <span>{t.kpm}</span>
        </div>
        <div className="stat">
          <strong data-testid="endless-acc">{Math.round(accuracyOf(s) * 100)}%</strong>
          <span>{t.accuracy}</span>
        </div>
        <div className="stat">
          <strong data-testid="endless-streak">{s.streak}</strong>
          <span>
            {t.streak} · {s.maxStreak > data.bestStreak && data.bestStreak > 0 ? <span className="endless-best" data-testid="endless-streak-record">★ {t.newRecord(s.maxStreak)}</span> : t.best(Math.max(data.bestStreak, s.maxStreak))}
          </span>
        </div>
        {mode === 'sprint' ? (
          <div className="stat stat-clock">
            <strong data-testid="endless-clock">{t.left(sprintLeft)}</strong>
            <span>{sprintStart === null ? t.sprintReady : t.bestSprint(bestSprint)}</span>
          </div>
        ) : (
          <div className="stat">
            <strong data-testid="endless-today">{t.today(Math.min(todayRounds, 9999), DAILY_GOAL)}</strong>
            <span>
              <span className="meter" aria-hidden="true">
                <span style={{ width: `${Math.min(100, (todayRounds / DAILY_GOAL) * 100)}%` }} />
              </span>
              {streakDays > 0 ? t.days(streakDays) : '\u00a0'}
              {pace.rounds > 0 ? (
                <span className="endless-pace" data-testid="endless-pace" title={t.paceHelp}>
                  {pace.goal === null ? t.paceNoGoal(pace.kpm) : `${pace.beaten ? '✓ ' : ''}${t.pace(pace.kpm, pace.goal)}`}
                </span>
              ) : (
                // Its line is kept free, so the editor does not move after the first round.
                <span className="endless-pace">{'\u00a0'}</span>
              )}
            </span>
          </div>
        )}
      </section>

      {dailyEnd ? (
        <DailyEndPanel end={dailyEnd} onAgain={again} onBack={() => switchMode('endless')} againRef={againButton} />
      ) : setEnd ? (
        <section className="panel endless-sprint-end" data-testid="endless-set-end">
          <h2 className="panel-title">{t.setDone(setEnd.rounds)}</h2>
          <p className="endless-score">{t.sprintScore(setEnd.kpm)}</p>
          <p>{t.setLine(setEnd.accuracy, setEnd.perfect, setEnd.rounds)}</p>
          {setEnd.record ? <p className="endless-best">★ {setEnd.best > 0 ? t.setRecord(setEnd.best) : t.setFirst}</p> : <p className="dim">{t.setBest(setEnd.best)}</p>}
          {setEnd.improved && (
            <p data-testid="endless-set-improved">
              ↑ <CodeText text={t.setImproved(label(setEnd.improved.command), Math.round(setEnd.improved.from * 100), Math.round(setEnd.improved.to * 100))} />
            </p>
          )}
          {setEnd.advice?.kind === 'weakest' ? (
            <p className="dim">
              <CodeText text={t.setNext(label(setEnd.advice.command))} />
            </p>
          ) : setEnd.advice ? (
            <p data-testid="endless-set-tip" data-kind={setEnd.advice.kind}>
              ⏱ {t.paceTip[setEnd.advice.kind](setEnd.advice.ms)}{' '}
              <button type="button" className="btn btn-quiet small" onClick={() => setEnd.advice && setEnd.advice.kind !== 'weakest' && startPractice(setEnd.advice.kind, setEnd.advice.ms)} data-testid="endless-practice">
                {t.practiceStart(PRACTICE_ROUNDS)}
              </button>
            </p>
          ) : null}
          <div className="actions">
            <button type="button" className="btn btn-primary" onClick={again} data-testid="endless-again" ref={againButton}>
              {t.setAgain}
            </button>
            <button type="button" className="btn" onClick={onExit} data-testid="endless-stop">
              {t.setStop}
            </button>
          </div>
        </section>
      ) : sprintEnd ? (
        <section className="panel endless-sprint-end" data-testid="endless-sprint-end">
          <h2 className="panel-title">{t.sprintDone}</h2>
          <p className="endless-score">{t.sprintScore(sprintEnd.kpm)}</p>
          <p>{t.sprintLine(sprintEnd.rounds, sprintEnd.acc, sprintEnd.streak)}</p>
          {sprintEnd.best && <p className="endless-best">★ {t.newBest}</p>}
          <div className="actions">
            <button type="button" className="btn btn-primary" onClick={again} data-testid="endless-again" ref={againButton}>
              {t.again}
            </button>
          </div>
        </section>
      ) : (
        <>
          {practicing && (
            <p className="dim small" data-testid="endless-practicing">
              ⏱ {t.practiceIntro[practicing]}
            </p>
          )}
          {drill && mode !== 'daily' && (
            <p className="dim small" data-testid="endless-drill">
              <CodeText text={t.drillIntro(drill.chapter, strings.chapters[drill.chapter] ?? '', [...drill.moves, ...drill.edits].map(label).join(' '))} />{' '}
              <button
                type="button"
                className="btn btn-quiet small"
                onMouseDown={keepFocus}
                onClick={() => {
                  setDrill(null);
                  drillRef.current = null;
                  onDrillEnd?.();
                  restart(true);
                }}
                data-testid="endless-drill-stop"
              >
                {t.drillStop}
              </button>
            </p>
          )}
          {mode === 'daily' && dailyRef.current && (
            <p className="dim small" data-testid="endless-daily-intro">
              <CodeText text={t.dailyIntro(dailyRef.current.date)} />
            </p>
          )}
          <p className="endless-focus" data-testid="endless-focus">
            <span className="dim">{t.focus}</span> <kbd className={focusUsed ? 'kbd-new' : undefined}>{label(focusCmd)}</kbd> <span className="dim">{describe(focusCmd)}</span>
          </p>
          {isEdit && <Target target={playing.round.target!} lines={lines} />}
          <div className="editor-wrap">
            <VimEditor
              key={playing.id}
              level={level}
              filterKey={filterKey}
              onGoalsDone={(done) => (done >= 1 ? finishRound() : undefined)}
              onState={onState}
              onWq={() => {}}
              onFocusChange={setFocused}
              onMouse={() => setHint(tg.mouse)}
              onComposition={() => setHint(needsKeyboard() ? tg.screenKeys : isTouchOnly() ? tg.imeTouch : tg.ime)}
            />
            {!focused && (
              <div className="focus-overlay" aria-live="polite">
                {t.focusLost}
              </div>
            )}
          </div>
          <div className="status-bar" role="status">
            <span>
              {strings.game.keys}
              {strings.colon}
              <strong data-testid="endless-keys">{keyCount}</strong>
              <span className="dim"> · {isEdit ? t.suggested(playing.round.best.length) : t.shortest(playing.round.best.length)}</span>
            </span>
            {mode === 'daily' && dailyRef.current ? (
              <DailyRace done={dailyRef.current.marks.length} set={s} vs={dailyRef.current.vs ?? 0} own={data.dailySets[dailyRef.current.date]?.kpm ?? 0} />
            ) : mode === 'endless' ? <SetRace set={setStats(setStartRef.current.stats, s)} best={data.bestSet[track === 'edit' ? 'e' : 'm'] ?? 0} /> : <span className="dim">{t.rounds(s.rounds)}</span>}
          </div>
        </>
      )}

      <p className="hint" data-testid="endless-feedback" aria-live="polite">
        {hint ? (
          <span key={bump} className="hint-bump">
            ⓘ <CodeText text={hint} />
          </span>
        ) : feedback && !ended ? (
          feedback.used <= feedback.bestLength ? (
            <span className="endless-perfect">{feedback.edit ? (feedback.used < feedback.bestLength ? t.beatSuggested(feedback.used) : t.matchSuggested(feedback.used)) : t.perfect(feedback.used)}</span>
          ) : (
            <>
              <CodeText text={feedback.edit ? t.longerEdit(feedback.used, feedback.best) : t.longer(feedback.used, feedback.best)} />
              {feedback.retry && (
                <span className="endless-retry" data-testid="endless-retry">
                  {' '}
                  <CodeText text={t.retry(label(feedback.retry))} />
                </span>
              )}
            </>
          )
        ) : (
          ' '
        )}
        {!hint && feedback?.practice && !ended && (
          <span data-testid="endless-practice-result">
            {' '}⏱ {t.practiceResult[feedback.practice.kind](feedback.practice.now, feedback.practice.before)} {feedback.practice.left > 0 ? t.practiceLeft(feedback.practice.left) : t.practiceDone}
          </span>
        )}
      </p>

      {/* Under the editor: above it, they would push the next target away from the eye. */}
      {paceBeat !== null && (
        <p className="notice" role="status" data-testid="endless-pace-beat">
          ★ {t.paceBeat(paceBeat)}
        </p>
      )}
      {opened && (
        <p className="notice" role="status" data-testid="endless-opened">
          ★ <CodeText text={t.opened(label(opened), describe(opened))} />
        </p>
      )}

      <section className="panel" aria-labelledby="skills-h" data-testid="endless-skills">
        <h2 id="skills-h" className="panel-title">
          {track === 'edit' ? t.editSkillsHeading : t.skillsHeading}
        </h2>
        <p className="dim small">
          {track === 'edit' ? t.editSkillsHelp : t.skillsHelp} {t.pinHelp}
        </p>
        <ul className="endless-skills">
          {ladder.slice(0, open.length + 1).map((c, i) => {
            const isOpen = i < open.length;
            const v = skillView(data, c);
            const pct = Math.round(v.mastery * 100);
            const done = isOpen && settled(data, c);
            const state = !isOpen ? (i === open.length ? t.next : t.locked) : done ? t.mastered : `${pct}%`;
            const detail = v.efficiency !== null && v.msPerKey !== null ? t.skillDetail(Math.round(v.efficiency * 100), (v.msPerKey / 1000).toFixed(1)) : '';
            const body = (
              <>
                <kbd>{label(c)}</kbd>
                <span className="meter" aria-hidden="true">
                  <span style={{ width: `${isOpen ? (done ? 100 : pct) : 0}%` }} />
                </span>
                <span className="skill-state">
                  {done ? '✓ ' : ''}
                  {state}
                  {pinned === c && ` · ${t.pinned}`}
                </span>
              </>
            );
            return (
              <li key={c} title={detail || undefined} className={`skill${isOpen ? '' : ' skill-locked'}${done ? ' skill-done' : ''}${c === focusCmd ? ' skill-focus' : ''}`} data-testid={`skill-${c}`}>
                {isOpen ? (
                  <button
                    type="button"
                    className="skill-btn"
                    aria-pressed={pinned === c}
                    onMouseDown={keepFocus}
                    onClick={() => {
                      if (dailyRef.current) return;
                      const next = pinned === c ? null : c;
                      setPinned(next);
                      pinnedRef.current = next;
                      if (next && focusCmd !== next) restart(true);
                    }}
                    data-testid={`pin-${c}`}
                  >
                    {body}
                  </button>
                ) : (
                  <span className="skill-body">{body}</span>
                )}
              </li>
            );
          })}
        </ul>
        {ladder.length > open.length + 1 && (
          <p className="dim small" data-testid="endless-later">
            <CodeText text={t.later(ladder.slice(open.length + 1).map(label).join(' '))} />
          </p>
        )}
      </section>

      <Progress data={data} today={today} track={track} streak={s.maxStreak} />
      {!storeOk && <p className="notice">ⓘ {t.noStore}</p>}
      <ReportProblem level={REPORT_LEVEL} keys={lastRound?.keys ?? []} shown={lastRound ? shownOf(lastRound.round) : null} />
    </main>
  );
}

/** Where the set is, and how its pace compares with the best set (ahead or behind, in words and a sign). */
function SetRace({ set, best }: { set: SessionStats; best: number }) {
  const kpm = kpmOf(set);
  return (
    <span className="dim" data-testid="endless-set">
      {t.setProgress(set.rounds, SET_ROUNDS)}
      {best > 0 && set.rounds >= 3 && <span data-testid="endless-race"> · {kpm >= best ? t.raceAhead(kpm - best) : t.raceBehind(best - kpm)}</span>}
    </span>
  );
}

/** Where the daily set is, and its pace against a friend's speed (from their link) or the player's best on it. */
function DailyRace({ done, set, vs, own }: { done: number; set: SessionStats; vs: number; own: number }) {
  const kpm = kpmOf(set);
  const race = done < 3 ? null : vs > 0 ? (kpm >= vs ? t.vsAhead(kpm - vs) : t.vsBehind(vs - kpm)) : own > 0 ? (kpm >= own ? t.ownAhead(kpm - own) : t.ownBehind(own - kpm)) : null;
  return (
    <span className="dim" data-testid="endless-daily">
      {t.dailyProgress(done, DAILY_ROUNDS)}
      {race && <span data-testid="endless-race"> · {race}</span>}
    </span>
  );
}

/** The daily set's result: speed, time, each round as ■ or □, against the friend and the player's best, and text to share. */
function DailyEndPanel({ end, onAgain, onBack, againRef }: { end: DailyEnd; onAgain: () => void; onBack: () => void; againRef: React.RefObject<HTMLButtonElement | null> }) {
  const { result, marks } = end;
  const share = dailyShareText({ date: end.date, result, marks, url: siteUrl() });
  return (
    <>
      <section className="panel endless-sprint-end" data-testid="endless-daily-end">
        <h2 className="panel-title">{t.dailyDone(end.date)}</h2>
        <p className="endless-score">{t.sprintScore(result.kpm)}</p>
        <p>{t.dailyLine(clock(result.ms), result.perfect, marks.length)}</p>
        {end.vs ? <p className={result.kpm > end.vs ? 'endless-best' : undefined} data-testid="endless-daily-vs">{result.kpm > end.vs ? t.dailyWin(end.vs) : t.dailyLose(end.vs, end.vs - result.kpm + 1)}</p> : null}
        {end.before && (end.better ? <p className="endless-best">{t.dailyBetter(end.before.kpm)}</p> : <p className="dim">{t.dailyBest(end.before.kpm)}</p>)}
        <p className="endless-marks" aria-label={t.dailyMarks(result.perfect, marks.length)} data-testid="endless-daily-marks">
          {marks.map((m, i) => `${i > 0 && i % 5 === 0 ? ' ' : ''}${m ? '■' : '□'}`).join('')}
        </p>
        <p className="dim small" aria-hidden="true">
          {t.dailyMarks(result.perfect, marks.length)}
        </p>
        <div className="actions">
          <button type="button" className="btn btn-primary" onClick={onAgain} data-testid="endless-again" ref={againRef}>
            {t.dailyAgain}
          </button>
          <button type="button" className="btn" onClick={onBack} data-testid="endless-daily-back">
            {t.dailyBack}
          </button>
        </div>
      </section>
      <ShareBox text={share} note={t.shareNote} />
    </>
  );
}

/**
 * Progress in one place (stage 56): keys per minute day by day (the last two weeks of this track),
 * this week against the last, the bests, and recent sessions folded away.
 */
function Progress({ data, today, track, streak }: { data: EndlessData; today: string; track: Track; streak: number }) {
  const days = recentDays(data, today, track, 14);
  const trend = weekTrend(data, today, track);
  const edit = track === 'edit';
  const bests = [
    (data.bestSet[edit ? 'e' : 'm'] ?? 0) > 0 && t.bestSetShort(data.bestSet[edit ? 'e' : 'm']!),
    (edit ? data.bestEditSprint : data.bestSprint) > 0 && t.bestSprintShort(edit ? data.bestEditSprint : data.bestSprint),
    Math.max(data.bestStreak, streak) > 0 && t.bestStreakShort(Math.max(data.bestStreak, streak)),
  ].filter((x): x is string => !!x);
  const sessions = data.sessions.filter((x) => (x.track ?? 'move') === track).slice(-5).reverse();
  if (!days.some((d) => d.log) && sessions.length === 0) return null;
  const max = Math.max(1, ...days.map((d) => d.kpm));
  const w = 14 * 22;
  const h = 64;
  return (
    <section className="panel" aria-labelledby="days-h" data-testid="endless-days">
      <h2 id="days-h" className="panel-title">
        {t.daysHeading}
      </h2>
      {days.some((d) => d.log) && <svg className="endless-days" viewBox={`-14 0 ${w + 28} ${h + 14}`} width={w + 28} height={h + 14} role="img" aria-label={days.filter((d) => d.log).map((d) => t.dayBar(d.date, d.kpm, d.log!.r)).join('; ')}>
        {days.map((d, i) => {
          const bh = d.log ? Math.max(2, (d.kpm / max) * (h - 4)) : 0;
          return (
            <g key={d.date}>
              {d.log ? <rect x={i * 22 + 3} y={h - bh} width={16} height={bh} fill={d.date === today ? 'var(--goal)' : 'var(--accent)'} /> : <rect x={i * 22 + 3} y={h - 1} width={16} height={1} fill="var(--text-dim)" />}
              {(i % 7 === 0 || d.date === today) && (
                <text x={i * 22 + 11} y={h + 12} textAnchor="middle" fontSize="9" fill="var(--text-dim)">
                  {d.date.slice(5)}
                </text>
              )}
            </g>
          );
        })}
      </svg>}
      <p className="small" data-testid="endless-trend">
        {trend.now === null ? t.trendNeed : trend.before === null ? t.trendWeek(trend.now) : t.trend(trend.now, trend.before)}
      </p>
      {bests.length > 0 && (
        <p className="small dim" data-testid="endless-bests">
          {t.bests} {bests.join(' · ')}
        </p>
      )}
      {sessions.length > 0 && (
        <details className="earlier" data-testid="endless-history">
          <summary>{t.historyHeading}</summary>
          <ol className="endless-history">
            {sessions.map((x, i) => (
              <li key={i}>
                <span className="dim">{x.date}</span> {t.modes[x.mode]} · {t.sprintScore(x.kpm)} · {Math.round(x.accuracy * 100)}% · {t.rounds(x.rounds)}
              </li>
            ))}
          </ol>
        </details>
      )}
    </section>
  );
}

/** The text to make, line by line, with what still differs marked (not only by color). */
function Target({ target, lines }: { target: readonly string[]; lines: readonly string[] }) {
  return (
    <section className="panel target" aria-labelledby="endless-target-h" data-testid="endless-target">
      <h2 id="endless-target-h" className="panel-title">
        {tg.target}
        {lines.length > target.length && <span className="target-extra"> · ✗ {tg.extraLines(lines.length - target.length)}</span>}
      </h2>
      <pre className="target-text">
        {target.map((line, i) => {
          const d = lineDiff(lines[i], line);
          return (
            <div key={i} className={d ? 'target-line target-line-diff' : 'target-line'}>
              <span className="target-mark" aria-label={d ? tg.lineDiffers : tg.lineMatches}>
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
  );
}
