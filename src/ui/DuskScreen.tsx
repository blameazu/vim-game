import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ROAD_STEPS, SKIP_COST, START_LIGHT, biggestLoss, brighter, hasRoad, knownOf, lightOf, roadsFrom, shortcut, type Loss, type Road, type Step } from '../core/dusk';
import { addRun } from '../core/duskData';
import { addRound, retryFocus, type Round } from '../core/endless';
import { CommandGate } from '../core/commands';
import { textEquals } from '../core/goals';
import { adviseRefused, type AdviceContext } from '../core/keyAdvice';
import { classifyKeyEvent } from '../core/keys';
import type { KeyValueStore } from '../core/storage';
import type { Key } from '../core/types';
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
import { Scene } from './dusk/Scene';
import { levelFor, nextTarget } from './dusk/round';
import { t } from './dusk/text';
import { REPORT_LEVEL, shownOf } from './endless/report';
import { searchesAhead } from './endless/searchAhead';
import { keepFocus, label } from './endless/shared';
import { useEndlessData } from './endless/useEndlessData';
import { prefetch } from './prefetch';
import { sfx } from './sound';
import { mouseKeys, strangeKey, unseenKey } from './strangeKey';
import '../styles/06-endless.css';
import '../styles/11-dusk.css';

const tg = pageStrings.game;
const ta = pageStrings.advice;

/** At a camp and after a run, keys do nothing for this long: the player was typing a moment ago. */
const PAUSE_MS = 700;
/** A target that took longer counts as this long for the player's practice. */
const MAX_ROUND_MS = 20_000;

export interface DuskScreenProps {
  store: KeyValueStore | null;
  today: string;
  /** What a command does, in the player's language. */
  describe: (command: string) => string;
  /** Commands the main path has taught so far. */
  learned: ReadonlySet<string>;
  onExit: () => void;
  monk?: (pose: 'normal' | 'cheer', scale: number) => ReactNode;
}

/** Resting at a camp, on the way, or the night is there. */
type Phase = { name: 'camp'; roads: Road[]; shortcut?: boolean } | { name: 'road'; road: Road } | { name: 'over'; loss: Loss | null; before: number; last: Round | null };

interface Playing {
  round: Round;
  id: number;
}
interface Said {
  light: number;
  used: number;
  best: string;
  length: number;
}

/** Before dark (stage 154): the rules are in core/dusk.ts. */
export function DuskScreen({ store, today, describe, learned, onExit, monk }: DuskScreenProps) {
  const { data, dataRef, setData, latest, storeOk } = useEndlessData(store);
  const random = useMemo(() => rng((Date.now() ^ (Math.random() * 2 ** 31)) >>> 0), []);
  const known = useRef(knownOf(dataRef.current, learned));
  /** What cost the last run the most: the next one begins with it. */
  const weakRef = useRef<string | null>(null);

  const [phase, setPhase] = useState<Phase>(() => ({ name: 'camp', roads: roadsFrom(dataRef.current, known.current, null, 0, random) }));
  const [chosen, setChosen] = useState(0);
  const [road, setRoad] = useState(0);
  const [step, setStep] = useState(0);
  const stepsRef = useRef<Step[]>([]);
  /** Steps of the roads behind, shortcuts too. */
  const behind = useRef(0);
  const seen = useRef(new Set<readonly string[]>());
  const [playing, setPlaying] = useState<Playing | null>(null);
  const [said, setSaid] = useState<Said | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [bump, setBump] = useState(0);
  const [keyCount, setKeyCount] = useState(0);
  const keysRef = useRef<Key[]>([]);
  const doneRef = useRef(false);
  const [lastStep, setLastStep] = useState<Step | null>(null);

  // The light: what was left at `since`, and it runs out from then on. `since` null: the clock stands.
  const clock = useRef<{ left: number; since: number | null }>({ left: START_LIGHT, since: null });
  const light = useCallback(() => {
    const { left, since } = clock.current;
    return Math.max(0, left - (since === null ? 0 : performance.now() - since));
  }, []);
  /** Time on this target, without the pauses. */
  const spent = useRef<{ ms: number; since: number | null }>({ ms: 0, since: null });
  const spentNow = () => spent.current.ms + (spent.current.since === null ? 0 : performance.now() - spent.current.since);
  const stop = useCallback(() => {
    clock.current = { left: light(), since: null };
    spent.current = { ms: spentNow(), since: null };
  }, [light]);

  // A road starts on its first key, and stands still while the player is elsewhere.
  const [waiting, setWaiting] = useState(true);
  const [focused, setFocused] = useState(true);
  const [away, setAway] = useState(false);
  useEffect(() => {
    const leave = () => setAway(true);
    const back = () => setAway(document.visibilityState === 'hidden');
    const seenChange = () => (document.visibilityState === 'hidden' ? leave() : back());
    window.addEventListener('blur', leave);
    window.addEventListener('focus', back);
    document.addEventListener('visibilitychange', seenChange);
    return () => {
      window.removeEventListener('blur', leave);
      window.removeEventListener('focus', back);
      document.removeEventListener('visibilitychange', seenChange);
    };
  }, []);
  const paused = phase.name === 'road' && (!focused || away);
  const moving = phase.name === 'road' && !waiting && !paused;
  useLayoutEffect(() => {
    if (!moving) return stop();
    const now = performance.now();
    clock.current = { left: light(), since: now };
    spent.current = { ms: spentNow(), since: now };
  }, [moving, light, stop]);

  const level = useMemo(() => (playing ? levelFor(playing.round, playing.id, known.current, t.title) : null), [playing]);
  const gate = useMemo(() => new CommandGate(level?.allowed ?? []), [level]);
  const usesCtrl = useMemo(() => !!level?.allowed.some((a) => a.startsWith('<C-')), [level]);

  const show = useCallback((round: Round) => {
    keysRef.current = [];
    setKeyCount(0);
    setHint(null);
    doneRef.current = false;
    spent.current = { ms: 0, since: spent.current.since === null ? null : performance.now() };
    setPlaying((p) => ({ round, id: (p?.id ?? 0) + 1 }));
  }, []);

  const ask = useCallback(
    (prev: Round | null, on: Road, n: number, retry: string | null = null) =>
      nextTarget(prev, { data: dataRef.current, known: known.current, road: on, n, today, random, retry, seen: seen.current }),
    [dataRef, today, random],
  );

  /** Off on a road: its light is there at once, and the clock waits for the first key. */
  const walk = useCallback(
    (on: Road) => {
      clock.current = { left: clock.current.left + on.gift, since: null };
      setWaiting(true);
      setFocused(true);
      setSaid(null);
      setStep(0);
      setPhase({ name: 'road', road: on });
      show(ask(null, on, road));
    },
    [ask, road, show],
  );

  /** From the first camp again. */
  const again = useCallback(() => {
    clock.current = { left: START_LIGHT, since: null };
    stepsRef.current = [];
    behind.current = 0;
    seen.current = new Set();
    known.current = knownOf(dataRef.current, learned);
    setRoad(0);
    setStep(0);
    setSaid(null);
    setChosen(0);
    setPlaying(null);
    setPhase({ name: 'camp', roads: roadsFrom(dataRef.current, known.current, null, 0, random, weakRef.current) });
  }, [dataRef, learned, random]);

  /** How far this run is. */
  const far = behind.current + (phase.name === 'camp' ? 0 : step);
  const farRef = useRef(far);
  farRef.current = far;
  const keep = useCallback(() => {
    const steps = farRef.current;
    if (steps > 0) {
      const d = latest();
      setData({ ...d, dusk: addRun(d.dusk, { date: today, steps }) });
    }
  }, [latest, setData, today]);

  // The night is there.
  useEffect(() => {
    if (!moving) return;
    const look = () => {
      if (light() > 0 || doneRef.current) return;
      doneRef.current = true;
      stop();
      const before = latest().dusk.best;
      const loss = biggestLoss(stepsRef.current);
      weakRef.current = loss?.command ?? null;
      keep();
      if (farRef.current > before && before > 0) sfx.fanfare();
      else sfx.clear(1);
      setPhase({ name: 'over', loss, before, last: playing?.round ?? null });
    };
    const id = window.setInterval(look, 100);
    return () => window.clearInterval(id);
  }, [moving, light, stop, keep, latest, playing]);

  // Left in the middle of a run: how far it got still counts.
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const keepRef = useRef(keep);
  keepRef.current = keep;
  useEffect(() => () => {
    if (phaseRef.current.name !== 'over') keepRef.current();
  }, []);

  const skip = useCallback(() => {
    if (phase.name !== 'road' || !playing || doneRef.current || paused) return;
    // Before the first key nothing is lost, and nothing is given: otherwise an easy start could be picked for free.
    clock.current = { left: Math.max(1, light() - SKIP_COST), since: moving ? performance.now() : null };
    setSaid({ light: -SKIP_COST, used: 0, best: '', length: 0 });
    show(ask(null, phase.road, road));
  }, [phase, playing, paused, moving, light, show, ask, road]);

  const finish = useCallback((): BurstOptions | undefined => {
    if (doneRef.current || phase.name !== 'road' || !playing) return undefined;
    doneRef.current = true;
    const { round } = playing;
    const keys = [...keysRef.current];
    const ms = Math.min(MAX_ROUND_MS, spentNow());
    const done: Step = { round, keys, ms };
    stepsRef.current = [...stepsRef.current, done];
    setLastStep(done);
    const gained = lightOf(road, !!round.target, round.best.length, keys.length);
    const had = light();
    const now = brighter(had, gained);
    clock.current = { left: now, since: performance.now() };
    const perfect = keys.length <= round.best.length;
    // What the sun really rose: near the top there is less room than the target gives.
    setSaid({ light: now - had, used: keys.length, best: round.best.join(''), length: round.best.length });
    setData(addRound(latest(), round, { used: keys.length, keys, ms }, today, learned).data);
    setStep(step + 1);
    if (step + 1 >= ROAD_STEPS) {
      stop();
      sfx.star(2);
      const jump = shortcut(clock.current.left);
      behind.current += ROAD_STEPS * (jump ? 2 : 1);
      setRoad(road + (jump ? 2 : 1));
      setChosen(0);
      setPlaying(null);
      setPhase({ name: 'camp', roads: roadsFrom(dataRef.current, known.current, phase.road.id, road + (jump ? 2 : 1), random), shortcut: jump });
      return undefined;
    }
    if (perfect) sfx.hit(step);
    else sfx.reached();
    show(ask(round, phase.road, road, retryFocus(round, keys, phase.road.commands)));
    return perfect ? undefined : { size: 'small' };
  }, [phase, playing, road, step, light, stop, latest, setData, dataRef, today, learned, random, ask, show]);

  // While this target is played, a helper does the searches the next one will likely need, as in endless practice.
  useEffect(() => {
    if (!playing) return;
    const jobs = searchesAhead({ ...playing, onText: 0, long: false, textIndex: 0, shownAt: 0 }, dataRef.current, known.current.moves, null, null);
    if (jobs) prefetch(jobs);
  }, [playing, dataRef]);

  const [lines, setLines] = useState<string[]>([]);
  useEffect(() => setLines(playing ? [...playing.round.text] : []), [playing]);
  const playingRef = useRef(playing);
  playingRef.current = playing;
  const onState = useCallback(
    (current: string[], m: string) => {
      // A late report from the editor of a finished target is not this one's.
      if (!playing || playingRef.current?.id !== playing.id) return;
      setLines(current);
      if (playing.round.target && m === 'normal' && textEquals(current, playing.round.target)) finish();
    },
    [playing, finish],
  );

  // Camps and the end: keys count only after a moment.
  const resting = phase.name !== 'road';
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setReady(false);
    if (!resting) return;
    const id = window.setTimeout(() => setReady(true), road === 0 && phase.name === 'camp' ? 0 : PAUSE_MS);
    return () => window.clearTimeout(id);
  }, [resting]); // eslint-disable-line react-hooks/exhaustive-deps
  const first = useRef<HTMLButtonElement>(null);
  const ways = useRef<(HTMLButtonElement | null)[]>([]);
  useEffect(() => {
    if (!ready) return;
    if (phase.name === 'over') first.current?.focus({ preventScroll: true });
    else ways.current[chosen]?.focus({ preventScroll: true });
  }, [ready, chosen, phase]);

  useLayoutEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'F2') {
        e.preventDefault();
        if (e.repeat) return;
        if (phase.name === 'road') skip();
        else if (phase.name === 'over' && ready) again();
        return;
      }
      if (phase.name === 'road' || (e.target as HTMLElement | null)?.closest?.('input, textarea, details')) return;
      // Another button has the focus (back, sound): Enter is its.
      const elsewhere = e.key === 'Enter' && document.activeElement instanceof HTMLButtonElement && !document.activeElement.closest('.dusk-rest');
      if (elsewhere) return;
      if (e.key === 'Enter') {
        // A button of this panel answers by itself; here it must wait like every key.
        const own = document.activeElement?.closest('.dusk-rest button');
        if (own && ready && !e.repeat) return;
        e.preventDefault();
        if (!ready || e.repeat) return;
        if (phase.name === 'over') again();
        else if (phase.roads[chosen]) walk(phase.roads[chosen]);
      } else if (phase.name === 'camp' && ready && phase.roads.length > 1 && ['h', 'l', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
        e.preventDefault();
        setChosen(e.key === 'h' || e.key === 'ArrowLeft' ? 0 : 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, ready, chosen, skip, again, walk]);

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
      if (!level) return block(null);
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
        case 'hint':
          e.preventDefault();
          return 'block';
        case 'ctrl':
        case 'key': {
          if (doneRef.current) return block(null);
          const before = refusedBefore.current;
          const wasWaiting = gate.waiting;
          const r = gate.feed(c.key, m, engine.idle(), m === 'prompt' ? (engine.prompt() ?? undefined) : undefined);
          if (!r.ok) {
            refusedBefore.current = c.key;
            const advice = adviseRefused({ key: c.key, result: r, gate, waiting: wasWaiting, caps: e.getModifierState('CapsLock'), before }, ctx);
            if (advice) return block(ta.key(advice));
            if (level.kind === 'edit' && m === 'normal' && engine.idle() && /^[A-Za-z0-9]$/.test(c.key) && (r.reason === 'notAllowed' || r.reason === 'unknown')) return block(tg.typeInNormal(c.key, 'i'));
            if (r.reason === 'insertKey') return block(tg.insertKey);
            if (r.reason === 'notAllowed') return block(tg.blocked(r.command, level.allowed.map(label)));
            return block(tg.unknown(c.key));
          }
          refusedBefore.current = null;
          if (m !== 'insert' && m !== 'prompt' && m !== 'confirm') engine.beforeNormalKey(c.key);
          setWaiting(false);
          keysRef.current.push(c.key);
          setKeyCount(keysRef.current.length);
          setHint(null);
          return 'pass';
        }
        default: // strangeKey has taken the others
          return 'block';
      }
    },
    [gate, level, usesCtrl, skip],
  );

  const steps = far;
  const best = data.dusk.best;
  const roadLoss = phase.name === 'camp' && road > 0 ? biggestLoss(stepsRef.current.slice(-ROAD_STEPS)) : null;
  const round = playing?.round ?? null;
  const isEdit = !!round?.target;
  const record = phase.name === 'over' && steps > phase.before;

  return (
    <main
      className="game endless dusk"
      data-testid="dusk"
      data-phase={phase.name}
      {...(phase.name === 'road' && round ? { 'data-best': round.best.join(' '), 'data-round': playing!.id } : {})}
    >
      <header className="game-header">
        <button type="button" className="btn btn-quiet" onClick={onExit}>
          ← {strings.endless.back}
        </button>
        <h1 className="game-title">{t.title}</h1>
        <span className="header-actions">
          {phase.name === 'road' && (
            <button type="button" className="btn" onMouseDown={keepFocus} onClick={skip} data-testid="dusk-skip">
              {t.skip}
            </button>
          )}
        </span>
      </header>

      <Scene light={light} jump={`${phase.name} ${playing?.id ?? 0}`} moving={moving} dark={phase.name === 'over'} road={phase.name === 'camp' && road > 0 ? road - 1 : road} step={step} from={behind.current - (phase.name === 'camp' && road > 0 ? ROAD_STEPS : 0)} steps={steps} best={phase.name === 'over' ? Math.max(phase.before, 0) : best} {...(monk ? { monk: (scale: number) => monk(phase.name === 'camp' && road > 0 ? 'cheer' : 'normal', scale) } : {})} />

      {phase.name === 'camp' && (
        <section className="panel dusk-rest" data-testid="dusk-camp" aria-labelledby="dusk-camp-h">
          <h2 id="dusk-camp-h" className="panel-title">
            {road === 0 ? t.start : t.camp(road)}
          </h2>
          {road === 0 ? <p>{t.rules}</p> : <p data-testid="dusk-coach">{roadLoss?.kind === 'keys' ? <Lost loss={roadLoss} /> : t.roadClean}{phase.shortcut && <span data-testid="dusk-shortcut"> {t.shortcut}</span>}</p>}
          <div className="dusk-ways">
            {phase.roads.map((r, i) => (
              <button
                key={r.id}
                type="button"
                className="btn dusk-way"
                data-chosen={chosen === i || undefined}
                ref={(el) => void (ways.current[i] = el)}
                onFocus={() => setChosen(i)}
                onClick={() => ready && walk(r)}
                data-testid={`dusk-way-${i}`}
              >
                <span className="dusk-way-kind">{t.kind[r.kind]}</span>{' '}
                <span className="dusk-way-keys">
                  {r.commands.map((c) => (
                    <Fragment key={c}>
                      <kbd>{label(c)}</kbd>{' '}
                    </Fragment>
                  ))}
                </span>
                <span className="dusk-way-gift">{t.gift(r.gift)}</span>
              </button>
            ))}
          </div>
          <p className="dim small">
            <CodeText text={t.choose} /> {road === 0 && t.giftWhy}
          </p>
        </section>
      )}

      {phase.name === 'over' && (
        <section className="panel endless-sprint-end dusk-rest" data-testid="dusk-over" aria-labelledby="dusk-over-h">
          <h2 id="dusk-over-h" className="dusk-far">
            {steps > 0 ? t.over(steps) : t.overNone}
          </h2>
          {phase.before > 0 && <p className={record ? 'endless-best' : 'dim'}>{record ? `★ ${t.record(phase.before)}` : steps === phase.before ? t.asFar : t.toBest(phase.before - steps)}</p>}
          {phase.last && (
            <p data-testid="dusk-last">
              <CodeText text={t.lastOne(phase.last.best.join(''))} />
            </p>
          )}
          {phase.loss && (
            <p data-testid="dusk-loss">
              {phase.loss.kind === 'keys' ? <Lost loss={phase.loss} example /> : <CodeText text={t.slow(label(phase.loss.command), phase.loss.msPerKey)} />} {hasRoad(known.current, phase.loss.command) && <CodeText text={t.nextTime(label(phase.loss.command))} />}
            </p>
          )}
          <div className="actions">
            <button type="button" className="btn btn-primary" onClick={() => ready && again()} ref={first} data-testid="dusk-again">
              {t.again}
            </button>
            <button type="button" className="btn" onClick={onExit} data-testid="dusk-stop">
              {t.stop}
            </button>
          </div>
        </section>
      )}

      {phase.name === 'road' && round && level && (
        <>
          <p className="endless-focus" data-testid="dusk-road">
            <span className="dim">{t.road}</span>{' '}
            {phase.road.commands.map((c) => (
              <kbd key={c} title={describe(c)}>
                {label(c)}
              </kbd>
            ))}
            {waiting && <span className="dim"> {t.waiting}</span>}
          </p>
          <div className={isEdit ? 'work work-beside dusk-work' : 'work dusk-work'}>
            {isEdit && <Target id="dusk-target" target={round.target!} lines={lines} />}
            <div className="editor-wrap">
              <VimEditor
                key={playing!.id}
                level={level}
                filterKey={filterKey}
                onGoalsDone={(done) => (done >= 1 ? finish() : undefined)}
                onState={onState}
                onWq={() => {}}
                onFocusChange={setFocused}
                onMouse={(m) => setHint(tg.mouse(mouseKeys(level, m)))}
                onComposition={() => setHint(unseenKey())}
              />
            </div>
            {/* All of it covered: the sun waits, so the text must too. */}
            {paused && (
              <div className="focus-overlay dusk-paused" aria-live="polite" data-testid="dusk-paused">
                {t.paused}
              </div>
            )}
          </div>
          <div className="status-bar">
            <span>
              {tg.keys}
              {strings.colon}
              <strong data-testid="dusk-keys">{keyCount}</strong>
            </span>
          </div>
          <p className="hint" data-testid="dusk-feedback" aria-live="polite">
            {hint ? (
              <span key={bump} className="hint-bump">
                ⓘ <CodeText text={hint} />
              </span>
            ) : said ? (
              said.light < 0 ? (
                t.skipped(-said.light)
              ) : (
                <>
                  <strong className="dusk-gained">{t.gained(said.light)}</strong> {said.used <= said.length ? <span className="endless-perfect">{t.clean(said.used)}</span> : <CodeText text={t.longer(said.used, said.best, said.length)} />}
                </>
              )
            ) : (
              ' '
            )}
          </p>
        </>
      )}
      {!storeOk && <p className="notice">ⓘ {t.noStore}</p>}
      <ReportProblem level={{ ...REPORT_LEVEL, id: 'before-dark', title: { en: t.title } }} keys={lastStep?.keys ?? []} shown={lastStep ? shownOf(lastStep.round) : null} />
    </main>
  );
}

/** Where keys were lost, and at the end of a run, one of those targets. */
function Lost({ loss, example = false }: { loss: Extract<Loss, { kind: 'keys' }>; example?: boolean }) {
  return (
    <>
      <CodeText text={t.lostKeys(loss.command, loss.times, loss.extra)} />
      {example && (
        <>
          {' '}
          <CodeText text={t.lostExample(loss.keys.join(''), loss.best.join(''), loss.times)} />
        </>
      )}
    </>
  );
}
