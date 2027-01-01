import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { CommandGate } from '../core/commands';
import {
  SPRINT_SECONDS,
  accuracyOf,
  addSession,
  emptySession,
  kpmOf,
  masteryOf,
  speedsOf,
  setStats,
  startDifficulty,
  summarize,
  type EndlessModeName,
  type Round,
  type SessionStats,
  type Track,
  pickFocus,
} from '../core/endless';
import { PRACTICE_ROUNDS, type PaceKind, type RoundTiming } from '../core/endlessPace';
import { textEquals } from '../core/goals';
import { adviseRefused, type AdviceContext } from '../core/keyAdvice';
import { classifyKeyEvent } from '../core/keys';
import type { KeyValueStore } from '../core/storage';
import type { Key, Level } from '../core/types';
import { VimEditor, type KeyDecision } from '../editor/VimEditor';
import { refused, type BurstOptions } from '../editor/effects';
import type { Engine } from '../editor/engine';
import { strings } from '../i18n';
import { pageStrings } from '../i18n/pages';
import { rng } from '../levels/kata';
import { CodeText } from './CodeText';
import { ReportProblem } from './ReportProblem';
import { Target } from './Target';
import { chapterOf } from './chapterOf';
import { setOwnMark, type EditSkill } from '../core/endlessEdit';
import type { OwnText } from '../core/ownText';
import { DailyEndPanel } from './endless/DailyEnd';
import { OwnTextForm } from './endless/OwnText';
import { FeedbackLine } from './endless/FeedbackLine';
import { Progress } from './endless/Progress';
import { DailyRace, SetRace } from './endless/Races';
import { SetEnd, type SetResult } from './endless/SetEnd';
import { Skills } from './endless/Skills';
import { SprintEnd } from './endless/SprintEnd';
import { StatsBar } from './endless/StatsBar';
import { editsOf, levelOf, movesOf, nextRound, wantsTwoPlace, type Drill } from './endless/nextRound';
import { endRound, starsOf } from './endless/roundEnd';
import { searchesAhead } from './endless/searchAhead';
import { keepFocus, label, t, type Daily, type DailyEnd, type Feedback, type Mode, type Playing, type Practice, type SprintResult } from './endless/shared';
import { useEndlessData } from './endless/useEndlessData';
import { prefetch, prepareTwoPlace, takeTwoPlace } from './prefetch';
import { sfx } from './sound';
import { mouseKeys, strangeKey, unseenKey } from './strangeKey';
import { useTyping } from './useTyping';
import '../styles/06-endless.css';

const tg = pageStrings.game;
const ta = pageStrings.advice;

/** A round longer than this (the player walked away) counts as this long. */
const MAX_ROUND_MS = 20_000;
/** After a sprint, keys do nothing for this long. */
const SCORE_PAUSE_MS = 800;
/** Rounds, counted over all visits, in which a newcomer sees what this round's other keys do (stage 131): one set. */
const NEWCOMER_ROUNDS = 25;
/** What a problem report names as the level: endless practice, with the last round in `shown`. */
const REPORT_LEVEL: Level = { kind: 'move', id: 'endless', version: 1, chapter: 0, title: { en: 'Endless practice', 'zh-TW': '無限練習' }, intro: [], newCommands: [], text: [], start: { line: 0, ch: 0 }, goals: [], allowed: [], recommended: { keys: [], reason: { en: '' } }, best: { keys: [], proven: true }, hints: [{ en: '' }, { en: '' }] };

/** The last round as a report shows it, on one line: the move, start, goal, shortest path and the text (lines split by |). */
const shownOf = (r: Round) =>
  `last round: ${r.target ? 'edit' : 'move'} ${r.focus}, start ${r.start.line + 1}:${r.start.ch + 1}${r.target ? '' : `, target ${r.goal.line + 1}:${r.goal.ch + 1}`}, shortest \`${r.best.join('')}\`, text \`${r.text.join(' | ')}\`${r.target ? `, to make \`${r.target.join(' | ')}\`` : ''}`;

/** A round on the player's own text, in a report: nothing of the text or the keys (stage 104). */
const OWN_SHOWN = "last round: on the player's own text (not sent)";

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
  drill?: Drill;
  /** The drill was stopped: back to plain endless practice. */
  onDrillEnd?: () => void;
  /** Commands the main path has taught so far: rounds ask for these first, and an edit that needs others waits (stages 87, 90). */
  learned?: ReadonlySet<string>;
  /** Moves and edits left out lately on the path, in endless names, with the day (stage 135). */
  weak?: ReadonlyMap<string, string>;
  /** Whether the daily set is open on the main path yet (as on the home screen). */
  dailyOpen?: boolean;
  /** Practice on the player's own text (stage 104): it is pasted here first. */
  own?: boolean;
  /** Back from the own text to the game's texts: the address follows. */
  onOwnEnd?: () => void;
  /** Opens practice on the player's own text. */
  onOwn?: () => void;
}

export function EndlessScreen({ store, today, describe, onExit, daily: dailyProp, onDaily, drill: drillProp, onDrillEnd, learned, weak, dailyOpen, own: ownProp, onOwnEnd, onOwn }: EndlessScreenProps) {
  const typing = useTyping();
  const learnedRef = useRef(learned);
  learnedRef.current = learned;
  const weakRef = useRef(weak);
  weakRef.current = weak;
  const random = useMemo(() => rng((Date.now() ^ (Math.random() * 2 ** 31)) >>> 0), []);
  const { data, dataRef, setData, latest, storeOk } = useEndlessData(store);

  const [mode, setMode] = useState<Mode>(dailyProp ? 'daily' : 'endless');
  // The daily set being played: its date, a friend's speed, and each finished round (shortest or not).
  // A set from a date to come is today's (it would only spoil tomorrow).
  const dailyRef = useRef<Daily | null>(dailyProp ? { ...dailyProp, date: dailyProp.date > today ? today : dailyProp.date, marks: [] } : null);
  const [dailyEnd, setDailyEnd] = useState<DailyEnd | null>(null);
  // A chapter drill: rounds ask only for its commands, which are allowed even if not open here yet.
  const [drill, setDrill] = useState(drillProp && !dailyProp && (drillProp.moves.length > 0 || drillProp.edits.length > 0) ? drillProp : null);
  const drillRef = useRef(drill);
  drillRef.current = drill;
  const [track, setTrack] = useState<Track>(drill && drill.moves.length === 0 ? 'edit' : 'move');
  // The player's own texts (stage 104): only in this page's memory. The pasted text is kept to change it.
  const [ownTexts, setOwnTexts] = useState<string[][] | null>(null);
  const ownRef = useRef(ownTexts);
  ownRef.current = ownTexts;
  const ownRawRef = useRef('');
  // What was changed in it on the way in (tabs, long lines), said once above the rounds.
  const [ownNote, setOwnNote] = useState('');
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

  const newPlaying = useCallback(
    (prev: Playing | null, opts: { skip?: boolean; retry?: string | null } = {}): Playing =>
      nextRound(prev, {
        data: dataRef.current,
        random,
        today,
        track: trackRef.current,
        daily: dailyRef.current,
        drill: drillRef.current,
        pinned: pinnedRef.current,
        practice: practiceRef.current,
        difficulty: difficultyRef.current.level,
        learned: learnedRef.current,
        weak: weakRef.current,
        own: ownRef.current,
        twoPlace: () => takeTwoPlace(prev?.id ?? 0),
        ...opts,
      }),
    [random, today, dataRef],
  );

  const [playing, setPlaying] = useState<Playing>(() => newPlaying(null));
  // The keys of this round, for what it missed.
  const roundKeysRef = useRef<Key[]>([]);
  // When each of those keys was pressed, ms after the round appeared; and the set's rounds so far (stage 70).
  // Only in memory: never stored or sent.
  const roundTimesRef = useRef<number[]>([]);
  const setTimingsRef = useRef<readonly RoundTiming[]>([]);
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
  const [sprintEnd, setSprintEnd] = useState<SprintResult | null>(null);
  // Sets in endless mode: where the set began, and its summary once it ends.
  const setStartRef = useRef<{ stats: SessionStats; mastery: Record<string, number>; speeds: Record<string, number> }>({ stats: emptySession(), mastery: masteryOf(dataRef.current, 'move'), speeds: speedsOf(dataRef.current, 'move') });
  const [setEnd, setSetEnd] = useState<SetResult | null>(null);
  const beginSet = useCallback((t: Track) => {
    setStartRef.current = { stats: sessionRef.current, mastery: masteryOf(dataRef.current, t), speeds: speedsOf(dataRef.current, t) };
    setTimingsRef.current = [];
    // What the last set end told (a beaten pace goal, a new move) is not told again at the next one (stage 144).
    setOpened(null);
    setPaceBeat(null);
  }, []);
  /** Pace tips given at set ends of this visit (stage 144): each once. */
  const tipsGivenRef = useRef<PaceKind[]>([]);
  const ended = sprintEnd !== null || setEnd !== null || dailyEnd !== null;
  const sprintLeft = sprintStart === null ? SPRINT_SECONDS : Math.max(0, SPRINT_SECONDS - Math.floor((now - sprintStart) / 1000));

  const level = useMemo(() => levelOf(playing, dataRef.current, drillRef.current, dailyRef.current !== null), [playing, dataRef]);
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

  /** Rounds on the player's own texts from now on, or on the game's again (null): a new set, on a new text. */
  const changeTexts = (next: string[][] | null) => {
    if (mode === 'endless') endSession('endless');
    else setSession(emptySession());
    if (mode === 'daily') {
      dailyRef.current = null;
      onDaily?.(null);
    }
    setMode('endless');
    ownRef.current = next;
    setOwnTexts(next);
    // A problem report has the last round in it, and that one may be on the player's text.
    setLastRound(null);
    setDailyEnd(null);
    setSprintStart(null);
    setSprintEnd(null);
    setSetEnd(null);
    setFeedback(null);
    practiceRef.current = null;
    setPracticing(null);
    difficultyRef.current = startDifficulty();
    beginSet(trackRef.current);
    keysRef.current = 0;
    roundKeysRef.current = [];
    roundTimesRef.current = [];
    setKeyCount(0);
    doneRef.current = false;
    setHint(null);
    retryRef.current = null;
    // Not from the last round: its text and place belong to the other texts.
    setPlaying((p) => ({ ...newPlaying(null), id: p.id + 1 }));
  };
  const startOwn = (own: OwnText, raw: string) => {
    ownRawRef.current = raw;
    const c = own.changed;
    setOwnNote(t.ownChanged(c.tabs, c.wrapped, c.foreign + c.long, c.cut));
    setOwnMark(own.chunks, own.mark);
    changeTexts(own.chunks);
  };
  // The browser's own Back leaves the player's text as well.
  useEffect(() => {
    if (!ownProp && ownRef.current) changeTexts(null);
  }, [ownProp]); // eslint-disable-line react-hooks/exhaustive-deps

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

  /** Practice one move until it is clicked again. */
  const pin = (command: string) => {
    if (dailyRef.current) return;
    const next = pinned === command ? null : command;
    setPinned(next);
    pinnedRef.current = next;
    if (next && playing.round.focus !== next) restart(true);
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

  /** Ends the round; returns how the target answers: smaller after wasted keys, with the streak (×3) if there is one. */
  const finishRound = useCallback((): BurstOptions | undefined => {
    if (doneRef.current) return undefined;
    doneRef.current = true;
    const round = playing.round;
    const keys = roundKeysRef.current;
    setLastRound({ round, keys: [...keys] });
    const after = endRound(
      { round, keys, times: roundTimesRef.current, used: keysRef.current, ms: Math.min(MAX_ROUND_MS, performance.now() - playing.shownAt) },
      {
        data: latest(),
        today,
        mode: modeRef.current,
        session: sessionRef.current,
        difficulty: difficultyRef.current,
        daily: dailyRef.current,
        drill: drillRef.current,
        pinned: pinnedRef.current,
        practice: practiceRef.current,
        retried: retriedRef.current,
        set: setStartRef.current,
        timings: setTimingsRef.current,
        learned: learnedRef.current,
        own: ownRef.current !== null,
        tipsGiven: tipsGivenRef.current,
      },
    );
    const tip = after.setEnd?.advice;
    if (tip && tip.kind !== 'weakest') tipsGivenRef.current = [...tipsGivenRef.current, tip.kind];
    setTimingsRef.current = after.timings;
    if (practiceRef.current && !after.practice) setPracticing(null);
    practiceRef.current = after.practice;
    if (after.paceBeat !== null) setPaceBeat(after.paceBeat);
    setSession(after.session);
    difficultyRef.current = after.difficulty;
    dailyRef.current = after.daily;
    if (after.dailyEnd) setDailyEnd(after.dailyEnd);
    if (after.setEnd) setSetEnd(after.setEnd);
    setData(after.data);
    for (const sound of after.sounds) {
      if (sound.kind === 'fanfare') sfx.fanfare();
      else if (sound.kind === 'clear') sfx.clear(sound.stars);
      else if (sound.kind === 'gotIt') sfx.gotIt();
      else if (sound.kind === 'reached') sfx.reached();
      else sfx.hit(sound.step);
    }
    retriedRef.current = after.retry;
    retryRef.current = after.retry;
    setFeedback(after.feedback);
    if (after.opened) setOpened(after.opened);
    restart(false);
    const { streak } = after.session;
    return streak === 0 ? { size: 'small' } : streak > 1 ? { label: `×${streak}` } : undefined;
  }, [playing, today, setData, latest, restart]);

  // While this round is played, a helper does the searches the next one will likely need (stage 78).
  useEffect(() => {
    const d = dataRef.current;
    const jobs = searchesAhead(playing, d, movesOf(d, drillRef.current), pinnedRef.current, dailyRef.current, ownRef.current);
    if (jobs) prefetch(jobs);
    // A player who has mastered every edit: a round with two places, made ahead for one of the next rounds (stage 116).
    const drill = drillRef.current;
    if (trackRef.current === 'edit' && !dailyRef.current && wantsTwoPlace(d, drill, pinnedRef.current, ownRef.current))
      prepareTwoPlace({ kind: 'two', focus: pickFocus(d, Math.random, 'edit', today, undefined, learnedRef.current, weakRef.current) as EditSkill, edits: editsOf(d, drill), motions: movesOf(d, drill) });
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
      const strange = strangeKey(e, c, ctx, { usesCtrl, plainArrows: false });
      if (strange) return block(strange.message, strange.preventDefault);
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
        case 'ctrl':
        case 'key': {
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
        default: // strangeKey has taken the others
          return 'block';
      }
    },
    [gate, level, usesCtrl, mode, sprintStart, ended, skip],
  );

  const s = session;
  const isEdit = !!playing.round.target;
  const focusCmd = playing.round.focus;
  const focusUsed = playing.round.uses.includes(focusCmd);
  // Someone who came straight here (stage 131): in their first set, what every untaught key of this round's shortest way does.
  const newcomer = !drill && !ownTexts && learned !== undefined && data.totalRounds < NEWCOMER_ROUNDS;
  const unknown = newcomer ? playing.round.uses.filter((c) => c !== focusCmd && !learned?.has(c)) : [];

  // A beaten pace goal and a new move (stage 90: one place for what a round brought, not a stack of boxes).
  const notices = (
    <>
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
    </>
  );

  const feedbackLine = <FeedbackLine hint={hint} bump={bump} feedback={feedback} ended={ended} />;

  // The own text is pasted first (stage 104).
  if (ownProp && !ownTexts && !dailyProp && !drill)
    return (
      <main className="game endless" data-testid="endless-own">
        <header className="game-header">
          <button type="button" className="btn btn-quiet" onClick={onExit}>
            ← {t.back}
          </button>
          <h1 className="game-title">{t.title}</h1>
        </header>
        <OwnTextForm initial={ownRawRef.current} onStart={startOwn} onStop={onOwnEnd} />
      </main>
    );

  return (
    <main className="game endless" data-typing={typing} data-testid="endless" data-best={playing.round.best.join(' ')} data-start={`${playing.round.start.line},${playing.round.start.ch}`} data-goal={`${playing.round.goal.line},${playing.round.goal.ch}`} data-round={playing.id} data-uses={playing.round.uses.join(" ")}>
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
          {/* On the player's own text there is only endless: no sprint best, no daily set (stage 104). */}
          {!ownTexts && <span className="segmented" role="group" aria-label={t.modeLabel}>
            {/* The daily set uses moves taught up to its chapter: its tab waits like its home entry (stage 90). A friend's link still opens it. */}
            {(['endless', 'sprint', 'daily'] as const).filter((m) => m !== 'daily' || dailyOpen !== false || mode === 'daily').map((m) => (
              <button key={m} type="button" className="btn" aria-pressed={mode === m} onMouseDown={keepFocus} onClick={() => switchMode(m)} data-testid={`endless-mode-${m}`}>
                {t.modes[m]}
              </button>
            ))}
          </span>}
          <button type="button" className="btn" onMouseDown={keepFocus} onClick={skip} data-testid="endless-skip">
            {mode === 'daily' ? t.dailyRestart : t.skip}
          </button>
        </span>
      </header>

      <StatsBar mode={mode} track={track} data={data} today={today} session={s} sprintStart={sprintStart} now={now} sprintLeft={sprintLeft} />

      {dailyEnd ? (
        <DailyEndPanel end={dailyEnd} onAgain={again} onBack={() => switchMode('endless')} againRef={againButton} />
      ) : setEnd ? (
        <SetEnd end={setEnd} onAgain={again} onStop={onExit} onPractice={startPractice} againRef={againButton} opened={opened}>
          {notices}
        </SetEnd>
      ) : sprintEnd ? (
        <SprintEnd end={sprintEnd} onAgain={again} againRef={againButton} />
      ) : (
        <div className="endless-window">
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
          {ownTexts && (
            <p className="dim small" data-testid="endless-own-intro">
              {t.ownIntro(ownTexts.length)} {ownNote}{' '}
              <button type="button" className="btn btn-quiet small" onMouseDown={keepFocus} onClick={() => changeTexts(null)} data-testid="endless-own-other">
                {t.ownOther}
              </button>{' '}
              <button
                type="button"
                className="btn btn-quiet small"
                onMouseDown={keepFocus}
                onClick={() => {
                  changeTexts(null);
                  onOwnEnd?.();
                }}
                data-testid="endless-own-stop"
              >
                {t.ownStop}
              </button>
            </p>
          )}
          {mode === 'daily' && dailyRef.current && (
            <p className="dim small" data-testid="endless-daily-intro">
              <CodeText text={t.dailyIntro(dailyRef.current.date)} />
              {/* A friend's link says at once what to beat (stage 131); the race line comes after 3 rounds. */}
              {(dailyRef.current.vs ?? 0) > 0 && <span data-testid="endless-daily-vs"> {t.dailyVs(dailyRef.current.vs!)}</span>}
            </p>
          )}
          <p className="endless-focus" data-testid="endless-focus" {...(playing.round.choice ? { 'data-choice': '' } : {})}>
            {playing.round.choice ? (
              // A choice round names no command (stage 141).
              <span className="dim">{t.choiceFocus}</span>
            ) : (
              <>
                <span className="dim">{t.focus}</span> <kbd className={focusUsed ? 'kbd-new' : undefined}>{label(focusCmd)}</kbd> <span className="dim">{describe(focusCmd)}</span>
                {/* The very first rounds say what to do (stage 90); it stays on this line, so nothing below moves when it goes. */}
                {!isEdit && data.totalRounds < 3 && <span className="dim"> · {t.firstRounds}</span>}
              </>
            )}
          </p>
          {/* Kept for the whole first set, even empty, so the editor does not move between rounds. */}
          {newcomer && (
            <p className="dim small" data-testid="endless-legend">
              {unknown.length > 0 ? (
                <>
                  {t.legend}{' '}
                  {unknown.map((c, i) => (
                    <span key={c}>
                      {i > 0 && ' · '}
                      <kbd>{label(c)}</kbd> {describe(c)}
                    </span>
                  ))}
                </>
              ) : (
                '\u00a0'
              )}
            </p>
          )}
          {isEdit && <Target id="endless-target" target={playing.round.target!} lines={lines} />}
          <div className="editor-wrap">
            <VimEditor
              key={playing.id}
              level={level}
              filterKey={filterKey}
              onGoalsDone={(done) => (done >= 1 ? finishRound() : undefined)}
              onState={onState}
              onWq={() => {}}
              onFocusChange={setFocused}
              onMouse={(m) => setHint(tg.mouse(mouseKeys(level, m)))}
              onComposition={() => setHint(unseenKey())}
            />
            {!focused && (
              <div className="focus-overlay" aria-live="polite">
                {t.focusLost}
              </div>
            )}
          </div>
          <div className="status-bar">
            <span>
              {tg.keys}
              {strings.colon}
              <strong data-testid="endless-keys">{keyCount}</strong>
              <span className="dim"> · {isEdit ? t.suggested(playing.round.best.length) : t.shortest(playing.round.best.length)}</span>
            </span>
            {mode === 'daily' && dailyRef.current ? (
              <DailyRace done={dailyRef.current.marks.length} set={s} vs={dailyRef.current.vs ?? 0} own={data.dailySets[dailyRef.current.date]?.kpm ?? 0} />
            ) : mode === 'endless' ? <SetRace set={setStats(setStartRef.current.stats, s)} best={data.bestSet[track === 'edit' ? 'e' : 'm'] ?? 0} /> : <span className="dim">{t.rounds(s.rounds)}</span>}
          </div>
          {feedbackLine}
        </div>
      )}

      {ended && feedbackLine}

      {/* Under the editor: above it, they would push the next target away from the eye. At the end of a set, inside its panel. */}
      {!setEnd && notices}

      <Skills data={data} track={track} pinned={pinned} focus={focusCmd} onPin={pin} learned={learned} />

      <Progress data={data} today={today} track={track} streak={s.maxStreak} />
      {!storeOk && <p className="notice">ⓘ {t.noStore}</p>}
      {/* Quiet, at the end, and not in the very first rounds: most players never need it (stage 104). */}
      {onOwn && !ownTexts && !drill && mode !== 'daily' && data.totalRounds >= 3 && (
        <p>
          <button type="button" className="btn btn-quiet small" onClick={onOwn} data-testid="endless-own-link">
            {t.ownLink}
          </button>
        </p>
      )}
      {/* The player's own text is never put in a report: only that the round was on it. */}
      <ReportProblem level={REPORT_LEVEL} keys={ownTexts ? [] : (lastRound?.keys ?? [])} shown={lastRound ? (ownTexts ? OWN_SHOWN : shownOf(lastRound.round)) : null} />
    </main>
  );
}
