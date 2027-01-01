/** The places the monk can stand, a reward each: drawn in the pixels of the map (scenery.ts). Not loaded by the home page. */
import { brush, chance, INK, picture, pine, SNOW, TEMPLE, type Rect } from './scenery';

/** The boards the monk stands on. */
const FLOOR = 6;

type Scene = (r: Rect, w: number, foot: number, rnd: () => number) => void;

const bands = (r: Rect, w: number, foot: number, colors: readonly string[]) =>
  colors.forEach((color, i) => {
    const y = Math.round((i * foot) / colors.length);
    r(color, 0, y, w, foot - y);
    if (i > 0) for (let x = i % 2; x < w; x += 2) r(color, x, y - 1);
  });

const disc = (r: Rect, x: number, y: number, size: number, color: string) => {
  for (let i = 0; i < size; i++) {
    const half = Math.round(Math.sqrt((size / 2) ** 2 - (i + 0.5 - size / 2) ** 2));
    r(color, x - half, y + i, half * 2);
  }
};

const hill = (r: Rect, w: number, foot: number, high: number, wave: number, at: number, color: string) => {
  for (let x = 0; x < w; x++) {
    const y = Math.round(high * (0.6 + 0.4 * Math.sin(x / wave + at)));
    r(color, x, foot - y, 1, y);
  }
};

const paperLamp = (r: Rect, x: number, drop: number) => {
  r(INK, x + 2, 0, 1, drop);
  r(INK, x, drop, 5, 7);
  r('#ff9d4a', x + 1, drop + 1, 3, 5);
  r('#ffe08a', x + 2, drop + 2, 1, 3);
};

const SCENES: Record<string, Scene> = {
  night(r, w, foot, rnd) {
    bands(r, w, foot, ['#232a5c', '#2f3a75', '#44508f', '#6669a6']);
    for (let n = 0; n < w / 3; n++) r(rnd() > 0.7 ? '#ffe9a3' : '#aab4e6', rnd() * w, rnd() * foot * 0.6);
    disc(r, w - 16, 3, 11, '#fff3c4');
    for (const [x, y, size] of [[w - 19, 6, 2], [w - 15, 9, 3], [w - 14, 5, 1]] as const) r('#f0d993', x, y, size, size === 3 ? 2 : size);
    hill(r, w, foot, 11, 9, 1, '#39437e');
    const roof = { o: '#1c2048', r: '#2a2f63', R: '#2a2f63', w: '#2a2f63', y: '#ffd23f', D: '#1c2048', s: '#1c2048' };
    picture(r, TEMPLE, -3, foot - TEMPLE.length, roof);
    hill(r, w, foot, 5, 6, 4, '#262d5e');
    paperLamp(r, w - 7, 13);
  },
  dawn(r, w, foot) {
    bands(r, w, foot, ['#7f6bb0', '#c97f9f', '#f0a07a', '#ffc978', '#ffe3a0']);
    disc(r, 9, foot - 17, 13, '#fff3c0');
    hill(r, w, foot, 11, 8, 2, '#b5708c');
    hill(r, w, foot, 7, 5, 0, '#7c4f76');
    for (const [x, y] of [[w - 12, 6], [w - 18, 9], [w - 7, 10]] as const) {
      r(INK, x, y, 2);
      r(INK, x + 2, y + 1);
      r(INK, x + 3, y, 2);
    }
  },
  bamboo(r, w, foot, rnd) {
    bands(r, w, foot, ['#d6ecae', '#bfe096', '#a3cf7e']);
    for (const [color, edge, step, from] of [['#86ba66', '#76ab5a', 7, 2], ['#4f9f48', '#33783f', 11, 0]] as const)
      for (let x = from; x < w; x += step + Math.floor(rnd() * 4)) {
        r(color, x, 0, 3, foot);
        r(edge, x + 2, 0, 1, foot);
        for (let y = Math.floor(rnd() * 8); y < foot; y += 8) {
          r(edge, x, y, 3);
          if (rnd() > 0.5) {
            r(color, x + 3, y - 1, 3);
            r(color, x + 5, y, 3);
          }
        }
      }
  },
  snow(r, w, foot, rnd) {
    bands(r, w, foot, ['#8fb6d6', '#a9cbe3', '#c6deed']);
    hill(r, w, foot, 12, 10, 0, '#dcebf4');
    for (let x = 5; x < w; x += 13) pine(r, x, foot - 3 + (x % 3), 1 + (x % 2));
    hill(r, w, foot, 4, 7, 2, SNOW);
    for (let n = 0; n < w / 2; n++) r(SNOW, rnd() * w, rnd() * foot, 1 + Math.round(rnd() * 0.7));
  },
};

export function drawScene(canvas: HTMLCanvasElement, name: string, width: number, height: number) {
  const r = brush(canvas, width, height);
  const foot = height - FLOOR;
  (SCENES[name] ?? SCENES.night!)(r, width, foot, chance(17));
  r(INK, 0, foot, width);
  r('#cf9a63', 0, foot + 1, width, 2);
  r('#a56c42', 0, foot + 3, width, FLOOR - 3);
  for (let x = 7; x < width; x += 13) r('#87553a', x, foot + 1, 1, FLOOR - 1);
}
