import type { Belt } from '../core/growth';

/**
 * The Modal monk: original 16x18 pixel art, drawn here by hand (no outside
 * assets). One string per row, one letter per pixel; see PALETTE.
 * Normal stance: palms together. Insert stance: brush raised, ready to write.
 */
const NORMAL = [
  '.......oo.......',
  '......oooo......',
  '.....ohhhho.....',
  '....ohhhhhho....',
  '....ohssssho....',
  '....osesseso....',
  '....osssssso....',
  '......osso......',
  '..oogggwwgggoo..',
  '.ogggggwwgggggo.',
  '.ogdgggssgggdgo.',
  '.ogdgggssgggdgo.',
  '..obbbbbbbbbbo..',
  '..ogggbggbgggo..',
  '..oggggggggggo..',
  '..odgggoogggdo..',
  '...oggo..oggo...',
  '..ooooo..ooooo..',
];

const INSERT = [
  '.......oo.......',
  '......oooo....i.',
  '.....ohhhho...k.',
  '....ohhhhhho..k.',
  '....ohssssho..k.',
  '....osesseso..k.',
  '....osssssso.oso',
  '......osso..ogo.',
  '..oogggwwgggggo.',
  '.ogggggwwggggo..',
  '.ogdggggggggo...',
  '.osdggggggggo...',
  '..obbbbbbbbbbo..',
  '..ogggbggbgggo..',
  '..oggggggggggo..',
  '..odgggoogggdo..',
  '...oggo..oggo...',
  '..ooooo..ooooo..',
];

/** Pixel letters to colors. Gi and belt colors come from CSS variables, so rewards are only CSS. */
const PALETTE: Record<string, string> = {
  o: 'var(--monk-outline)',
  h: 'var(--monk-hair)',
  s: 'var(--monk-skin)',
  e: 'var(--monk-outline)',
  w: 'var(--monk-collar)',
  g: 'var(--gi)',
  d: 'var(--gi-shade)',
  b: 'var(--belt)',
  k: 'var(--monk-brush)',
  i: 'var(--monk-outline)',
};

export const MONK_POSES = { normal: NORMAL, insert: INSERT };
export const MONK_PALETTE = PALETTE;
export const MONK_SIZE = { width: NORMAL[0]!.length, height: NORMAL.length };

export interface MonkProps {
  pose?: 'normal' | 'insert';
  gi: string;
  belt: Belt;
  /** Screen pixels per art pixel. */
  scale?: number;
  label: string;
}

export function Monk({ pose = 'normal', gi, belt, scale = 6, label }: MonkProps) {
  const rows = pose === 'insert' ? INSERT : NORMAL;
  const rects: React.ReactNode[] = [];
  rows.forEach((row, y) => {
    // Merge runs of the same color into one rect: fewer elements, no seams.
    let x = 0;
    while (x < row.length) {
      const c = row[x]!;
      let end = x + 1;
      while (end < row.length && row[end] === c) end++;
      const fill = PALETTE[c];
      if (fill) rects.push(<rect key={`${y}-${x}`} x={x} y={y} width={end - x} height={1} style={{ fill }} />);
      x = end;
    }
  });
  return (
    <svg
      className="monk"
      data-gi={gi}
      data-belt={belt}
      data-pose={pose}
      data-testid="monk"
      viewBox={`0 0 ${MONK_SIZE.width} ${MONK_SIZE.height}`}
      width={MONK_SIZE.width * scale}
      height={MONK_SIZE.height * scale}
      shapeRendering="crispEdges"
      role="img"
      aria-label={label}
    >
      {rects}
    </svg>
  );
}
