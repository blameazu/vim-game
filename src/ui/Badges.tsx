import { PixelArt, type Palette } from './Pixel';
import { EMBLEM_PALETTE } from './Emblem';
import { BELTS, BLACK_BELT_DAYS, type Belt } from '../core/growth';

/**
 * One 7x7 badge per achievement, drawn by hand like the chapter emblems
 * (docs/art.md). Earned badges use the emblem colors; locked ones are a
 * flat silhouette in the border color.
 */
// prettier-ignore
export const BADGES: Record<string, readonly string[]> = {
  // A flag: the first level.
  'first-level': ['.taaa..', '.taaaaa', '.taaa..', '.t.....', '.t.....', '.t.....', 'ttt....'],
  // Three stars.
  'three-stars': ['.......', '.w...w.', 'www.www', '.w...w.', '...w...', '..www..', '...w...'],
  // Under par: an arrow down.
  'under-par': ['...a...', '...a...', '...a...', 'a..a..a', '.a.a.a.', '..aaa..', '...a...'],
  // A crown: new best known.
  'new-best-known': ['.......', 'w..w..w', 'ww.w.ww', 'wwwwwww', 'wwwwwww', '.wwwww.', '.......'],
  // Coming back: a turning arrow.
  comeback: ['..aaa.a', '.a...aa', 'a...aaa', 'a......', 'a.....a', '.a...a.', '..aaa..'],
  // The dot command.
  'dot-trick': ['.......', '.......', '.......', '..aaa..', '..aaa..', '..aaa..', '.......'],
  // No hints: a crossed-out bulb.
  'no-hints-chapter': ['r.www..', '.rwwww.', '.wrwww.', '..wrw..', '..ttr..', '..tttr.', '...t..r'],
  // Survivor: the way out, like the chapter 0 emblem.
  survivor: ['ddddddd', 'dbbbbbd', 'dbbbbbd', 'dbbbbad', 'dbbbbbd', 'dbbbbbd', 'ddddddd'],
  // Mover: arrows four ways.
  mover: ['...a...', '..aaa..', '.a.a.a.', 'aaaaaaa', '.a.a.a.', '..aaa..', '...a...'],
  // Macros: a tape reel.
  'no-repeat': ['.ttttt.', 't.....t', 't.r.r.t', 't.....t', 't.www.t', 't.....t', '.ttttt.'],
  // Search and change: a magnifying glass.
  'find-change': ['.www...', 'w...w..', 'w.a.w..', 'w...w..', '.www...', '....tt.', '.....tt'],
  // Ctrl commands: a key cap with a ^.
  'ctrl-hand': ['ttttttt', 't..a..t', 't.a.a.t', 'ta...at', 't.....t', 'ttttttt', 'ddddddd'],
  // Stops, only looking: an eye.
  'only-looking': ['.......', '..ttt..', '.t...t.', 't..a..t', '.t...t.', '..ttt..', '.......'],
  // Editor: a pencil.
  editor: ['.....rr', '....wrr', '...www.', '..www..', '.www...', 'tww....', 'tt.....'],
  // A perfect chapter: an open book.
  'perfect-chapter': ['.......', 'tt...tt', 'tatttat', 'taataat', 'tatttat', 'ttttttt', '...t...'],
  // Every level at three stars: one big star.
  'all-three-stars': ['...w...', '...w...', 'wwwwwww', '.wwwww.', '..www..', '.ww.ww.', 'w.....w'],
  // A real task: a briefcase.
  'first-task': ['.......', '..ttt..', '..t.t..', 'ttttttt', 'tdddddt', 'tdddddt', 'ttttttt'],
  // Every task: a checked list.
  'all-tasks': ['a.ttttt', '.......', 'a.ttttt', '.......', 'a.ttttt', '.......', 'a.ttttt'],
  // The daily puzzle: a sun.
  'first-daily': ['w..w..w', '.w...w.', '..www..', 'wwwwwww', '..www..', '.w...w.', 'w..w..w'],
  // Both tiers: a short bar and a long one.
  'both-tiers': ['.......', 'aaa....', 'aaa....', '.......', 'wwwwwww', 'wwwwwww', '.......'],
  // Seven days: a calendar with seven marks.
  'seven-days': ['.r...r.', 'ttttttt', 't.....t', 'taaaaat', 't.....t', 'taa...t', 'ttttttt'],
  // A review: two cards.
  'first-review': ['dddd...', 'd..d...', 'd.tttt.', 'ddt..t.', '..t..t.', '..tttt.', '.......'],
  // A weekly quest: a scroll.
  'first-quest': ['.wwwww.', 'w.....w', '.w.tt.w', '.w....w', '.w.tt.w', '.w....w', '.wwwww.'],
  // Belts: a knot in the belt's color.
  'yellow-belt': ['.......', '.......', 'wwwwwww', '...w...', '..w.w..', '.w...w.', '.......'],
  'green-belt': ['.......', '.......', 'aaaaaaa', '...a...', '..a.a..', '.a...a.', '.......'],
  'black-belt': ['.......', 'ttttttt', 'tdddddt', 'ttttttt', '..t.t..', '.t...t.', '.......'],
  // Mastering a command: a medal.
  'master-one': ['r.....r', '.r...r.', '..r.r..', '..www..', '.wwtww.', '.wwwww.', '..www..'],
  // Half an area: a half-filled square.
  'half-area': ['ttttttt', 'taaa..t', 'taaa..t', 'taaa..t', 'taaa..t', 'taaa..t', 'ttttttt'],
};

export const BADGE_SIZE = 7;

const LOCKED_PALETTE: Palette = Object.fromEntries(Object.keys(EMBLEM_PALETTE).map((k) => [k, 'var(--border)']));

export function Badge({ id, earned, scale = 3 }: { id: string; earned: boolean; scale?: number }) {
  const rows = BADGES[id];
  if (!rows) return null;
  return (
    <PixelArt
      rows={rows}
      palette={earned ? EMBLEM_PALETTE : LOCKED_PALETTE}
      scale={scale}
      className="badge"
      testId={`badge-${id}`}
      data={{ earned: String(earned) }}
    />
  );
}

/** A belt with its knot: k is the belt color, o the outline (so the black belt shows on a dark page). */
// prettier-ignore
export const BELT_ART: readonly string[] = [
  'ooooooooooo',
  'okkkkkkkkko',
  'okkkkkkkkko',
  'ooookkkoooo',
  '...okoko...',
  '..oko.oko..',
  '..oo...oo..',
];

/** The rank where each belt starts: a new belt every two ranks. */
export const beltStartRank = (belt: Belt) => BELTS.indexOf(belt) * 2 + 1;

const BELT_PALETTE: Palette = { k: 'var(--belt)', o: 'var(--text-dim)' };
const BELT_LOCKED: Palette = { o: 'var(--border)' };

export interface BeltPathText {
  heading: string;
  names: Record<string, string>;
  /** "from rank 3" */
  from: (rank: number) => string;
  /** What the black belt asks for besides its rank. */
  practice: (days: number, of: number) => string;
  current: string;
  reached: string;
  ahead: string;
}

/** Every belt in order: reached ones in color, the current one marked, later ones as outlines. */
export function BeltPath({ belt, days, text }: { belt: Belt; days: number; text: BeltPathText }) {
  const at = BELTS.indexOf(belt);
  return (
    <section className="block belt-path" aria-labelledby="belt-path-h" data-testid="belt-path">
      <h2 id="belt-path-h" className="block-title">
        {text.heading}
      </h2>
      <ol className="belt-list">
        {BELTS.map((b, i) => {
          const state = i < at ? 'reached' : i === at ? 'current' : 'ahead';
          return (
            <li key={b} className={`belt-step belt-${state}`} data-belt={b} data-state={state} data-testid={`belt-${b}`}>
              <PixelArt rows={BELT_ART} palette={i <= at ? BELT_PALETTE : BELT_LOCKED} scale={3} className="belt-art" />
              <span className="belt-label">
                {i === at && <span aria-hidden="true">▸ </span>}
                {text.names[b] ?? b}
              </span>
              <span className="dim small">
                {text.from(beltStartRank(b))} · {text[state]}
              </span>
              {b === 'black' && state === 'ahead' && <span className="dim small">{text.practice(Math.min(days, BLACK_BELT_DAYS), BLACK_BELT_DAYS)}</span>}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
