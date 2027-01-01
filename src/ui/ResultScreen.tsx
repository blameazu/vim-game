import { naiveKeys } from '../core/naive';
import { useEffect, useLayoutEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import type { Key, Level, PlayRecord } from '../core/types';
import { coach } from '../core/coach';
import { coachInstead, coachNext, coachWhy, insteadText } from './coachText';
import { goalProgress } from '../core/goals';
import { keysForStars, parOf } from '../core/scoring';
import { alikeTaken, wayTaken } from '../core/ways';
import { recordFrames, setupOf } from '../editor/engine';
import { loc, strings } from '../i18n';
import { pageStrings } from '../i18n/pages';
import { KeyChips } from './KeyChips';
import { Replay } from './Replay';
import { Stars } from './Stars';
import { CodeText } from './CodeText';
import { usePrefersReducedMotion } from './usePrefersReducedMotion';
import { sfx } from './sound';
import { stillTyping } from './stillTyping';
import '../styles/07-feel.css';

const t = strings.result;
const STEP_MS = 450;
/** The stars land this far apart (02-monk.css). Seen before, they come quicker. */
const STAR_GAP_MS = 220;
const AGAIN_GAP_MS = 90;
/** When each star has landed: on the card at 60% of 280 ms. */
const starLands = (i: number, gap: number) => i * gap + 170;

export interface ResultScreenProps {
  level: Level;
  record: PlayRecord;
  learned: ReadonlySet<string>;
  /** What the level is about; the coach names these first. */
  topic?: ReadonlySet<string>;
  /** Best known path before this play. */
  known: { keys: Key[]; proven: boolean; mine: boolean };
  /** Your fewest keys here before this play, when this one beat it. */
  improvedFrom?: number;
  /** Nothing new: finished before with the same stars, in as few keys. */
  again?: boolean;
  /** This play raised your rank. */
  rankUp?: boolean;
  hasNext: boolean;
  /** What comes next, on the button that goes there. */
  nextLabel?: string;
  /** Between the score and the coach: a chapter just finished. */
  milestone?: ReactNode;
  /** Right under the buttons: XP, share box, review note. */
  extra?: ReactNode;
  /** The player's monk beside the stars. */
  scene?: ReactNode;
  /** After the replays, for whoever scrolls: the board, questions and feedback. */
  footer?: ReactNode;
  /** Offered with E: endless practice, when its first moves were just learned. */
  onEndless?: () => void;
  onRetry: () => void;
  onNext: () => void;
  onLevels: () => void;
}

export function ResultScreen({ level, record, learned, topic, known, improvedFrom, again, rankUp, hasNext, nextLabel, milestone, extra, scene, footer, onEndless, onRetry, onNext, onLevels }: ResultScreenProps) {
  const playerKeys = useMemo(() => record.keys.map((k) => k.key), [record]);
  const recommended = level.recommended.keys;
  const setup = useMemo(() => setupOf(level), [level]);
  const playerFrames = useMemo(() => recordFrames(setup, playerKeys), [setup, playerKeys]);
  const recFrames = useMemo(() => recordFrames(setup, recommended), [setup, recommended]);
  const report = useMemo(
    () =>
      coach({
        level,
        learned,
        player: { keys: playerKeys, frames: playerFrames },
        better: { keys: recommended, frames: recFrames },
        bestLength: known.keys.length,
        bestProven: known.proven,
        ...(topic ? { topic } : {}),
      }),
    [level, learned, topic, playerKeys, playerFrames, recommended, recFrames, known],
  );
  // The stars are heard as they land; then your bar shrinks to the new best, and a rank up comes last.
  const { stars } = record;
  const gap = again ? AGAIN_GAP_MS : STAR_GAP_MS;
  const better = improvedFrom !== undefined;
  const shrinksAt = starLands(stars, gap);
  useEffect(() => {
    const ids = Array.from({ length: stars }, (_, i) => window.setTimeout(() => sfx.star(i), starLands(i, gap)));
    if (better) ids.push(window.setTimeout(() => sfx.shorter(), shrinksAt));
    if (rankUp) ids.push(window.setTimeout(() => sfx.fanfare(), shrinksAt + (better ? 650 : 150)));
    return () => ids.forEach((id) => window.clearTimeout(id));
  }, [stars, gap, better, shrinksAt, rankUp]);
  // Played exactly like the recommended path: a replay would show what the player just did.
  const sameWay = playerKeys.length === recommended.length && playerKeys.every((key, i) => key === recommended[i]);
  const reduced = usePrefersReducedMotion();
  const maxStep = Math.max(playerKeys.length, recommended.length);
  const [step, setStep] = useState(reduced ? maxStep : 0);
  const [playing, setPlaying] = useState(!reduced && !sameWay);

  useEffect(() => {
    if (!playing) return;
    if (step >= maxStep) {
      setPlaying(false);
      return;
    }
    const id = window.setTimeout(() => setStep((s) => s + 1), STEP_MS);
    return () => window.clearTimeout(id);
  }, [playing, step, maxStep]);

  const togglePlay = () => {
    if (playing) setPlaying(false);
    else {
      if (step >= maxStep) setStep(0);
      setPlaying(true);
    }
  };

  // Listens as soon as the screen is drawn (layout effect): an ordinary effect runs later and loses a quick key.
  useLayoutEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      // Typing in a form (the feedback box) is not a shortcut.
      if ((e.target as HTMLElement | null)?.closest?.('input, textarea, select')) return;
      // Enter and Space belong to a focused button, link or fold.
      const onButton = !!(e.target as HTMLElement | null)?.closest?.('button, a, summary');
      // The last keys of the level, still coming: they are not an answer to this screen.
      if (stillTyping(e)) return;
      if (e.key === 'Enter' && !onButton) {
        e.preventDefault();
        if (hasNext) onNext();
        else onLevels();
      } else if (e.key === 'r' || e.key === 'R' || e.key === 'F2') {
        e.preventDefault();
        onRetry();
      } else if (e.key === 'l' || e.key === 'L') {
        e.preventDefault();
        onLevels();
      } else if ((e.key === 'e' || e.key === 'E') && onEndless) {
        e.preventDefault();
        onEndless();
      } else if (e.key === ' ' && !onButton && !sameWay) {
        e.preventDefault();
        togglePlay();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const naive = useMemo(() => naiveKeys(level), [level]);
  const tip = report.tip;
  const rec = recommended.length;
  const par = parOf(level);
  const ways = (level.kind === 'edit' && level.ways) || [];
  const taken = useMemo(() => (level.kind === 'edit' ? wayTaken(level, playerKeys) : null), [level, playerKeys]);
  // Another sensible way, done well: say when it is the better choice instead of what it left out.
  const goodWay = taken && playerKeys.length > rec && playerKeys.length <= par ? taken : null;
  const alike = useMemo(() => (goodWay ? null : alikeTaken(level, playerKeys)), [goodWay, level, playerKeys]);
  const instead = useMemo(() => (goodWay || alike ? null : coachInstead(tip, level, playerKeys)), [goodWay, alike, tip, level, playerKeys]);
  const why = goodWay ? loc(goodWay.when) : alike ? (alike.length <= 2 ? pageStrings.coach.alikeWhy(alike) : loc(level.recommended.reason)) : instead ? insteadText(instead) : coachWhy(tip, loc(level.recommended.reason), level);
  const next = goodWay || alike ? null : coachNext(tip, level, playerKeys, instead?.better);
  // When 2 and 3 stars need the same keys (very short levels), name the 3 stars.
  const goal = record.stars === 1 && keysForStars(2, par) === keysForStars(3, par) ? 3 : record.stars + 1;
  const nextStar =
    record.stars < 3 && record.hintsUsed === 0 ? t.nextStar(goal, keysForStars(goal as 2 | 3, par)) : null;
  const shortest = Math.min(known.keys.length, tip.kind === 'beat' && tip.newBest ? record.totalKeys : Infinity);
  // Numbers that are the same share a row: three equal bars say one thing three times.
  const yours = known.mine || (tip.kind === 'beat' && tip.newBest);
  const oneBest = rec === shortest && !yours;
  const atBest = oneBest && record.totalKeys === rec;
  // Nothing better to compare with: the way without the new commands shows what they are worth.
  const plain = atBest && naive && naive.keys > rec ? naive : null;
  const longest = Math.max(record.totalKeys, rec, shortest, plain?.keys ?? 0);
  const bar = (n: number) => ({ '--part': n / longest }) as CSSProperties;

  return (
    <main className="result" data-testid="result">
      <section className="panel result-top">
        {scene}
        <div className="result-said">
          <h1 className="result-title" aria-describedby="result-stars result-you">
            {t.heading}{strings.colon}<span className="dim">{loc(level.title)}</span>
          </h1>

          <div className="score-row">
            <div className="score-stars" id="result-stars" style={{ '--star-gap': `${gap}ms` } as CSSProperties}>
              <Stars count={record.stars} label={t.starsLabel(record.stars)} large />
              {nextStar && <p className="next-star">{nextStar}</p>}
              {record.hintsUsed > 0 && <p className="dim small">{t.hintUsed}</p>}
            </div>
            {/* Bars on one scale: how much longer your way was shows before the numbers are read. */}
            <dl className={atBest && !plain ? 'score-table score-alone' : 'score-table'}>
              <div className={better ? 'score-you score-shorter' : 'score-you'} id="result-you" style={{ ...bar(record.totalKeys), ...(improvedFrom !== undefined ? { '--was': Math.min(1, improvedFrom / longest), '--shrinks-at': `${shrinksAt}ms` } : {}) } as CSSProperties}>
                <dt>{t.you}</dt>
                <dd data-testid="result-keys">{t.keys(record.totalKeys)}</dd>
              </div>
              {!atBest && (
                <div style={bar(rec)}>
                  <dt>{t.recommended}</dt>
                  <dd>{t.keys(rec)}</dd>
                </div>
              )}
              {!oneBest && (
                <div style={bar(shortest)}>
                  <dt>{known.proven ? t.shortest : t.bestKnown}</dt>
                  <dd data-testid="best-known">
                    {t.keys(shortest)}
                    {yours && <span className="dim small"> ({t.yours})</span>}
                  </dd>
                </div>
              )}
              {plain && (
                <div style={bar(plain.keys)} data-testid="naive-keys">
                  <dt>{t.naiveRow(plain.kind)}</dt>
                  <dd>{t.keys(plain.keys)}</dd>
                </div>
              )}
            </dl>
          </div>
          {improvedFrom !== undefined && (
            <p className="improved" data-testid="improved">
              {t.improved(improvedFrom, record.totalKeys)}
            </p>
          )}
          {naive && naive.keys > rec && !plain && !milestone && (
            <p className="dim naive-keys" data-testid="naive-keys">
              {t.naive(naive.kind, naive.keys, record.totalKeys)}
            </p>
          )}
        </div>
      </section>

      {milestone}

      <section className="panel coach" aria-labelledby="coach-h">
        <h2 id="coach-h" className="panel-title">
          {t.coach}
        </h2>
        <p data-testid="coach-tip">
          <CodeText text={goodWay ? pageStrings.coach.tookWay(loc(goodWay.name), record.totalKeys, rec) : alike ? pageStrings.coach.alike(record.totalKeys, rec) : pageStrings.coach.tip(tip)} />
        </p>
        <p className="coach-why" data-testid="coach-why">
          <CodeText text={why} />
        </p>
        {next && (
          <p data-testid="coach-next">
            <CodeText text={next} />
          </p>
        )}
        {level.recommended.whyLonger && rec > known.keys.length && (
          <p className="dim small" data-testid="why-longer">
            <CodeText text={t.whyLonger(known.keys, loc(level.recommended.whyLonger))} />
          </p>
        )}
      </section>

      {/* The way on comes before everything that can wait, so it is on the first screen. */}
      <div className="actions">
        {hasNext ? (
          <button type="button" className="btn btn-primary" onClick={onNext} data-testid="next">
            {nextLabel}
          </button>
        ) : (
          <span className="all-done">{t.allDone}</span>
        )}
        <button type="button" className="btn" onClick={onRetry} data-testid="retry">
          {t.retry}
        </button>
        {!sameWay && (
          <button type="button" className="btn" onClick={togglePlay} data-testid="replay-toggle">
            {playing ? t.pause : t.replay}
          </button>
        )}
        <button type="button" className="btn btn-quiet" onClick={onLevels}>
          {t.levels}
        </button>
      </div>

      {extra}

      {!sameWay && (
        <div className="replays">
          <Replay
            level={level}
            keys={playerKeys}
            frames={playerFrames}
            progress={goalProgress(level, playerFrames)}
            label={t.you}
            step={step}
            highlight={goodWay || alike ? undefined : report.playerRange}
            testId="replay-player"
          />
          <Replay
            level={level}
            keys={recommended}
            frames={recFrames}
            progress={goalProgress(level, recFrames)}
            label={t.recommended}
            step={step}
            highlight={goodWay || alike ? undefined : report.betterRange}
            testId="replay-recommended"
          />
        </div>
      )}

      {ways.length > 0 && (
        <details className="panel ways" data-testid="ways">
          {/* The names alone say that there is more than one way; the keys are for whoever wants them. */}
          <summary>
            {pageStrings.coach.ways}
            {strings.colon}
            <span className="dim">{ways.map((way) => loc(way.name)).join(' · ')}</span>
          </summary>
          {ways.map((way) => (
            <div key={way.name.en} className="way">
              <h3 className="way-name">
                <CodeText text={loc(way.name)} /> <span className="dim small">· {t.keys(way.keys.length)}</span>
                {way === taken && <span className="way-mine small"> · ✓ {pageStrings.coach.yourWay}</span>}
              </h3>
              <KeyChips keys={way.keys} />
              <p className="dim">
                <CodeText text={loc(way.when)} />
              </p>
            </div>
          ))}
        </details>
      )}

      {footer}
    </main>
  );
}
