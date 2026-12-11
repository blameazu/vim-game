import type { Belt } from '../core/growth';
import { PixelArt } from './Pixel';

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

/** Cheer: both fists up. Head, belt and legs match the other poses. */
const CHEER = [
  '.......oo.......',
  'ooo...oooo...ooo',
  'oso..ohhhho..oso',
  'ogo.ohhhhhho.ogo',
  'ogo.ohssssho.ogo',
  'ogo.osesseso.ogo',
  'ogo.osssssso.ogo',
  'ogo...osso...ogo',
  '.ogggggwwgggggo.',
  '..oggggwwggggo..',
  '..ogdggssggdgo..',
  '..ogdggssggdgo..',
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

export type MonkPose = 'normal' | 'insert' | 'cheer';
export const MONK_POSES: Record<MonkPose, readonly string[]> = { normal: NORMAL, insert: INSERT, cheer: CHEER };
export const MONK_PALETTE = PALETTE;
export const MONK_SIZE = { width: NORMAL[0]!.length, height: NORMAL.length };

export interface MonkProps {
  pose?: MonkPose;
  gi: string;
  belt: Belt;
  /** Screen pixels per art pixel. */
  scale?: number;
  label: string;
}

export function Monk({ pose = 'normal', gi, belt, scale = 6, label }: MonkProps) {
  return (
    <PixelArt
      rows={MONK_POSES[pose]}
      palette={PALETTE}
      scale={scale}
      label={label}
      className="monk"
      testId="monk"
      data={{ gi, belt, pose }}
    />
  );
}
