/**
 * The land the path runs through, drawn pixel by pixel on a canvas: a shore, autumn woods and snow, up to the
 * temple. Everything here is counted in pixels of the picture, which are SCALE screen pixels wide.
 */
const INK = '#23213d';
const SNOW = '#ffffff';
const SKY = '#8ecbe6';
const HAZE = '#b9e0ea';
const CLOUD = '#fffdf2';
/** Ground, light, dark, path, edge of the path, cliff, dark cliff, light cliff. */
const LANDS = [
  ['#7dbb4e', '#a4d468', '#56953f', '#f3dc9c', '#d8b56c', '#b67d4d', '#87553a', '#d29c63'],
  ['#d99a3d', '#efbb58', '#b9742c', '#f3dfb0', '#cf9f62', '#96573b', '#6b3a30', '#b4714b'],
  ['#e9f2f6', SNOW, '#c4d9e6', '#cdb79a', '#a98f77', '#7f93ab', '#5c6d88', '#a3b5c9'],
] as const;
const SHORE = 0;
const SNOWY = 2;

/** From one chapter to the next, and from one terrace to the one above it. */
const STEP = 38;
export const TERRACE = 39;
const MOST_IN_A_ROW = 11;

export interface Row {
  /** Places on it, in the order they are walked. */
  xs: number[];
  y: number;
  land: number;
}
export interface Land {
  width: number;
  height: number;
  rows: Row[];
  /** The place on the first row shown. */
  from: number;
  /** Where the temple stands, if the end of the path is in sight. */
  temple: { x: number; y: number } | null;
}

/** Where every chapter stands: along the first terrace, back along the second, and so on, at most `most` terraces around `here`. The header, and any notice under it, covers `head`. */
export function layOut(count: number, here: number, width: number, most: number, head: number): Land {
  const wide = Math.max(3, Math.min(MOST_IN_A_ROW, Math.floor((width - 28) / STEP)));
  const all = Math.ceil(count / wide);
  const shown = Math.min(most, all);
  const first = Math.max(0, Math.min(all - shown, Math.floor(here / wide) - 1));
  // Behind the header there is only sky.
  const height = TERRACE * shown + Math.max(TERRACE, head + 14);
  const left = Math.round((width - (wide - 1) * STEP) / 2);
  const place = (row: number, k: number) => left + (row % 2 ? wide - 1 - k : k) * STEP;
  const rows = Array.from({ length: shown }, (_, i): Row => {
    const row = first + i;
    const own = Math.min(wide, count - row * wide);
    return { xs: Array.from({ length: own }, (_, k) => place(row, k)), y: height - 16 - i * TERRACE, land: Math.min(SNOWY, Math.floor((row * wide) / MOST_IN_A_ROW)) };
  });
  const last = rows.at(-1)!;
  const temple = first + shown === all ? { x: place(all - 1, Math.min(wide - 1, last.xs.length)), y: last.y - 40 } : null;
  return { width, height, rows, from: first * wide, temple };
}

type Rect = (color: string, x: number, y: number, w?: number, h?: number) => void;

/** The same picture every time: chance with a fixed start. */
function chance(seed: number): () => number {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

function brush(canvas: HTMLCanvasElement, width: number, height: number): Rect {
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext('2d')!;
  return (color, x, y, w = 1, h = 1) => {
    g.fillStyle = color;
    g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  };
}

function peak(r: Rect, x: number, top: number, wide: number, foot: number, color: string, shade: string) {
  for (let y = top; y < foot; y++) {
    const half = Math.round((((y - top) / (foot - top)) * wide) / 2) + 1;
    r(color, x - half, y, half * 2);
    r(shade, x + Math.round(half * 0.25), y, half - Math.round(half * 0.25));
  }
}

function sky(r: Rect, width: number, foot: number, rnd: () => number) {
  r(SKY, 0, 0, width, foot);
  r(HAZE, 0, foot - 22, width, 22);
  for (let x = 0; x < width; x += 2) r(HAZE, x, foot - 24);
  for (let x = 60, i = 0; x < width + 40; x += 105, i++) {
    const top = foot - 30 - ((i * 5) % 9);
    const wide = 88 + ((i * 17) % 34);
    peak(r, x, top, wide, foot, '#86b0cd', '#739fbf');
    for (let y = 0; y < 7; y++) {
      const half = Math.round(((y / (foot - top)) * wide) / 2) + 1;
      r(CLOUD, x - half, top + y, half * 2 - (y > 4 ? rnd() * 5 : 0));
    }
  }
  for (let x = 14, i = 0; x < width + 40; x += 109, i++) peak(r, x, foot - 20 + (i % 3), 64 + ((i * 11) % 27), foot, '#6793b5', '#5784a7');
  for (let x = 16, i = 0; x < width; x += 118, i++) cloud(r, x, foot - 28 - ((i * 7) % 6));
}

function cloud(r: Rect, x: number, y: number) {
  r(CLOUD, x + 4, y, 10, 2);
  r(CLOUD, x, y + 2, 20, 3);
  r(HAZE, x + 2, y + 5, 15);
}

function pine(r: Rect, x: number, y: number) {
  r('#4a3230', x + 4, y + 11, 2, 3);
  for (let i = 0; i < 5; i++) {
    const w = 2 + i * 2;
    r('#2d6a5a', x + 5 - w / 2, y + i * 2, w, 3);
    r('#1d4a45', x + 5, y + i * 2 + 2, w / 2);
    r(SNOW, x + 5 - w / 2, y + i * 2, Math.max(2, w - 3));
  }
}

function maple(r: Rect, x: number, y: number, red: boolean) {
  const [leaf, shade] = red ? ['#c8452f', '#97301f'] : ['#e8892f', '#bf641c'];
  r('#5b352c', x + 5, y + 8, 2, 6);
  r(leaf, x + 3, y, 6, 9);
  r(leaf, x + 1, y + 2, 10, 6);
  r(shade, x + 6, y + 6, 5, 2);
  r(shade, x + 3, y + 8, 6);
  r('#ffd97a', x + 3, y + 2, 2);
}

function palm(r: Rect, x: number, y: number) {
  r('#8a5a3a', x + 6, y + 4, 2, 10);
  r('#3b8a4c', x + 1, y + 2, 12, 2);
  r('#3b8a4c', x, y + 4, 3, 2);
  r('#3b8a4c', x + 11, y + 4, 3, 2);
  r('#56ad58', x + 4, y, 6, 2);
}

function house(r: Rect, x: number, y: number, roof: string) {
  r(INK, x, y + 4, 20, 10);
  r('#f7ead0', x + 1, y + 5, 18, 8);
  r(roof, x - 2, y + 2, 24, 4);
  r(roof, x + 1, y, 18, 2);
  r(INK, x + 8, y + 8, 4, 5);
  r('#7fc4dd', x + 3, y + 8, 3, 2);
  r('#7fc4dd', x + 14, y + 8, 3, 2);
}

function ground(r: Rect, width: number, top: number, high: number, land: number, rnd: () => number) {
  const [color, light, dark] = LANDS[land]!;
  r(color, 0, top, width, high);
  r(light, 0, top, width);
  for (let i = 0; i < width * 0.4; i++) r(rnd() > 0.5 ? dark : light, rnd() * width, top + 2 + rnd() * (high - 4), rnd() > 0.7 ? 2 : 1);
}

function trees(r: Rect, width: number, top: number, land: number, from: number) {
  for (let x = from, i = 0; x < width; x += 36 + ((i * 13) % 23), i++) {
    if (land === SNOWY) pine(r, x, top - 6);
    else if (land !== SHORE) maple(r, x, top - 5, i % 3 !== 0);
    else if (i % 4 === 2) house(r, x, top - 5, i % 8 === 2 ? '#c9483d' : '#3f6fae');
    else palm(r, x, top - 5);
  }
}

export function drawLand(canvas: HTMLCanvasElement, { width, height, rows, from, temple }: Land) {
  const r = brush(canvas, width, height);
  const rnd = chance(7);
  sky(r, width, rows.at(-1)!.y - 8, rnd);
  for (let i = rows.length - 1; i >= 0; i--) {
    const { xs, y, land } = rows[i]!;
    const [color, , dark, path, edge, cliff, cliffDark, cliffLight] = LANDS[land]!;
    ground(r, width, y - 13, 24, land, rnd);
    const ends = [...xs, ...(temple && i === rows.length - 1 ? [temple.x] : [])];
    const [a, b] = [Math.min(...ends) - 12, Math.max(...ends) + 12];
    r(edge, a, y - 1, b - a, 7);
    r(path, a, y - 3, b - a, 7);
    for (let n = 0; n < (b - a) / 7; n++) r(edge, a + 2 + rnd() * (b - a - 6), y - 2 + rnd() * 5, 2);
    if (i > 0 || from > 0) {
      r(dark, 0, y + 10, width);
      r(cliff, 0, y + 11, width, 16);
      for (let x = 0; x < width; x++) {
        if (rnd() > 0.84) r(cliffDark, x, y + 12 + rnd() * 7, 1, 5);
        if (rnd() > 0.9) r(cliffLight, x, y + 11 + rnd() * 5, 3, 2);
        r(color, x, y + 11, 1, Math.floor(rnd() * 3));
      }
    } else {
      r(CLOUD, 0, y + 10, width);
      r('#4fb3cf', 0, y + 11, width, 8);
      for (let n = 0; n < width / 11; n++) r('#8fd6e4', rnd() * width, y + 12 + rnd() * 4, 5);
    }
    trees(r, width, y - 13, land, 4 + ((i * 11) % 17));
  }
  // Steps up to the next terrace, at the end where the path turns.
  rows.slice(1).forEach((up, i) => {
    const [x, top, foot] = [up.xs[0]! - 6, up.y + 4, rows[i]!.y - 3];
    r(INK, x - 1, top, 14, foot - top);
    for (let y = top; y < foot; y += 3) r('#ecd9ac', x, y, 12, 2);
  });
  if (!temple) return;
  const { x, y } = temple;
  [18, 26, 34].forEach((w, i) => {
    const top = y + i * 9;
    r(INK, x - w / 2 - 1, top + 2, w + 2, 2);
    r('#b5323a', x - w / 2, top, w, 3);
    r(SNOW, x - w / 2 + 2, top - 1, w - 4);
    r('#f7ead0', x - w / 2 + 2, top + 4, w - 4, 5);
    r(INK, x - 2, top + 5, 4, 4);
  });
  r(INK, x - 1, y - 5, 2, 4);
}

/** The strip of sky and land at the top of every other page. */
export function drawHorizon(canvas: HTMLCanvasElement, width: number, height: number, land: number) {
  const r = brush(canvas, width, height);
  const rnd = chance(11);
  r(SKY, 0, 0, width, height);
  r(HAZE, 0, height - 12, width, 12);
  for (let x = 0; x < width; x += 2) r(HAZE, x, height - 14);
  for (let x = 20, i = 0; x < width + 40; x += 88, i++) peak(r, x, height - 13 + (i % 3), 60 + ((i * 11) % 27), height, '#a4cbdf', '#97c1d8');
  ground(r, width, height - 5, 5, land, rnd);
  r(LANDS[land]![2], 0, height - 1, width);
}
