import { LANDS, brush, chance, ground, sky, trees } from '../scenery';
import { ROAD_STEPS } from '../../core/dusk';

/** The road of a run, and the night over it: pictures on canvases, counted in pixels of the picture. */

export const HEIGHT = 46;
/** Where the player's feet are. */
export const FEET = HEIGHT - 8;
/** The night's edge fades over this many pixels. */
export const EDGE = 24;

const NIGHT = '#1b1a3a';
const GLOW = '#e8892f';

/** Where the player stands after `step` targets of a road, in a picture this wide. */
export const placeOf = (step: number, width: number) => Math.round(width * 0.46 + (step * width * 0.44) / ROAD_STEPS);
/** How far behind the player the night is, with this much light left (0 to 1): at 1 just out of the picture. */
export const gapOf = (light: number, width: number) => Math.round(light * width * 0.46);

/** A road from one camp to the next: a stone for each step, and the next camp at its end. */
export function drawRoad(canvas: HTMLCanvasElement, width: number, land: number, road: number) {
  const r = brush(canvas, width, HEIGHT);
  const rnd = chance(5 + road);
  sky(r, width, HEIGHT - 16);
  const top = HEIGHT - 18;
  ground(r, width, top, 18, land, rnd);
  // None beside the camp: a tent in front of a house is neither.
  trees(r, placeOf(ROAD_STEPS, width) - 18, FEET - 3, land, 6 + ((road * 17) % 29));
  const [, , dark, path, edge] = LANDS[land]!;
  r(edge, 0, FEET - 2, width, 7);
  r(path, 0, FEET - 4, width, 7);
  for (let n = 0; n < width / 7; n++) r(edge, rnd() * width, FEET - 3 + rnd() * 5, 2);
  r(dark, 0, HEIGHT - 1, width);
  for (let i = 0; i <= ROAD_STEPS; i++) {
    const x = placeOf(i, width);
    if (i < ROAD_STEPS) r(edge, x - 3, FEET, 7, 2);
    else camp(r, x + 19, FEET - 3);
  }
}

/** A tent, its foot at y. */
function camp(r: ReturnType<typeof brush>, x: number, y: number) {
  for (let i = 0; i < 11; i++) {
    r('#23213d', x - i - 1, y - 11 + i, i * 2 + 2);
    if (i > 0) r(i % 4 < 2 ? '#c9483d' : '#f7ead0', x - i, y - 11 + i, i * 2);
  }
  r('#23213d', x - 2, y - 5, 4, 5);
}

/** The night, to be moved over the road: all dark, with stars, and at its right edge the last glow of the sun. */
export function drawNight(canvas: HTMLCanvasElement, width: number) {
  const r = brush(canvas, width, HEIGHT);
  const rnd = chance(29);
  const full = width - EDGE;
  r(NIGHT, 0, 0, full, HEIGHT);
  for (let n = 0; n < full / 9; n++) r(rnd() > 0.5 ? '#fffdf2' : '#8f8cc0', rnd() * full, rnd() * (HEIGHT - 20));
  // Fewer and fewer dark pixels: an edge without a gradient.
  const grain = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  for (let x = 0; x < EDGE; x++) {
    for (let y = 0; y < HEIGHT; y++) {
      const g = grain[(y % 4) * 4 + (x % 4)]! / 16;
      if (g >= x / (EDGE * 0.6)) r(NIGHT, full + x, y);
      else if (g > x / EDGE && g < 0.7) r(GLOW, full + x, y);
    }
  }
}
