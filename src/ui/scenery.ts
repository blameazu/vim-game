/**
 * The land the path runs through, drawn pixel by pixel on a canvas: a shore, autumn woods and snow, up to the
 * temple. Everything here is counted in pixels of the picture, which are SCALE screen pixels wide.
 */
export const INK = '#23213d';
export const SNOW = '#ffffff';
const SKY = '#8ecbe6';
const HAZE = '#b9e0ea';
const CLOUD = '#fffdf2';
const SEA = '#4fb3cf';
const WAVE = '#8fd6e4';
/** Ground, light, dark, path, edge of the path, cliff, dark cliff, light cliff. */
export const LANDS = [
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
/** Cliff or beach, and the sea under the lowest terrace. */
const FOOT = 9;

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
  /** The middle of the stream, in the same gap between signs on every terrace. */
  stream: number;
}

/** Where every chapter stands: along the first terrace, back along the second, and so on, at most `most` terraces around `here`. The header, and any notice under it, covers `head`. */
export function layOut(count: number, here: number, width: number, most: number, head: number): Land {
  const wide = Math.max(3, Math.min(MOST_IN_A_ROW, Math.floor((width - 28) / STEP)));
  const all = Math.ceil(count / wide);
  const shown = Math.min(most, all);
  const first = Math.max(0, Math.min(all - shown, Math.floor(here / wide) - 1));
  // Behind the header there is only sky.
  const height = TERRACE * shown + Math.max(TERRACE, head + 14) + FOOT;
  const left = Math.round((width - (wide - 1) * STEP) / 2);
  const place = (row: number, k: number) => left + (row % 2 ? wide - 1 - k : k) * STEP;
  const rows = Array.from({ length: shown }, (_, i): Row => {
    const row = first + i;
    const own = Math.min(wide, count - row * wide);
    return { xs: Array.from({ length: own }, (_, k) => place(row, k)), y: height - 16 - FOOT - i * TERRACE, land: Math.min(SNOWY, Math.floor((row * wide) / MOST_IN_A_ROW)) };
  });
  const last = rows.at(-1)!;
  const temple = first + shown === all ? { x: place(all - 1, Math.min(wide - 1, last.xs.length)), y: last.y - 40 } : null;
  return { width, height, rows, from: first * wide, temple, stream: left + Math.floor(wide * 0.4 - 0.5) * STEP + STEP / 2 };
}

export type Rect = (color: string, x: number, y: number, w?: number, h?: number) => void;
/** Light, middle, dark, outline. */
type Tones = readonly [string, string, string, string];

const GREEN: Tones = ['#8fcf5a', '#4f9f48', '#33783f', '#1f4a35'];
const RED: Tones = ['#f2894a', '#d24a30', '#9c3222', '#5b2420'];
const ORANGE: Tones = ['#ffd06a', '#ee9a33', '#c46a1f', '#6b3a1c'];
const GOLD: Tones = ['#fff0a0', '#f2c53d', '#cf9428', '#6f4a1c'];
const TRUNK = '#6b4433';

/** Pixels written out: a letter is a color, a dot is nothing. */
const PALM = [
  '...gg....gg....',
  '.ggllg..glllg..',
  'gllggggggggllg.',
  'glg.ogglggo.glg',
  'gg.ogglgogggogg',
  'o.ogloTtTogloo.',
  '..gloo.Tt.ooglo',
  '..go...Tt...go.',
  '..o....Tt...o..',
  '......Tto......',
  '......Tt.......',
  '......Tto......',
  '.....Tto.......',
  '.....Tt........',
  '.....Tto.......',
  '.....Tt........',
  '....TTtt.......',
];
const HOUSE = [
  '...........ooo..',
  '...oooooooooco..',
  '..orrrrrrrroco..',
  '..oRRRRRRRRRoo..',
  '.orrrrrrrrrrrro.',
  '.oRRRRRRRRRRRRo.',
  'orrrrrrrrrrrrrro',
  'oooooooooooooooo',
  '.owwwwwwwwwwwwo.',
  '.owbbowwoDDowwo.',
  '.owbBowwoDDowwo.',
  '.owooowwoDdowwo.',
  '.osssssso DDoso.',
  '.ooooooooooooooo',
];
export const TEMPLE = [
  '.................o.................',
  '................oyo................',
  '................oyo................',
  '........oo.....orrro.....oo........',
  '........oRoooorrrrrrroooooRo.......',
  '.........oRRrrrrrrrrrrrrRRo........',
  '..........oooooooooooooooo.........',
  '............owwwooowwwo............',
  '............owywo.owywo............',
  '....oo....oorrrrrrrrrrroo....oo....',
  '....oRooorrrrrrrrrrrrrrrrroooRo....',
  '.....oRRrrrrrrrrrrrrrrrrrrrRRo.....',
  '......ooooooooooooooooooooooo......',
  '........owwwwwwooowwwwwwo..........',
  '........owywwywo.owywwywo..........',
  'oo....oorrrrrrrrrrrrrrrrrrroo....oo',
  'oRoooorrrrrrrrrrrrrrrrrrrrrrrooooRo',
  '.oRRrrrrrrrrrrrrrrrrrrrrrrrrrrrRRo.',
  '..ooooooooooooooooooooooooooooooo..',
  '....owwwwwwwwwwooowwwwwwwwwwo......',
  '....owyywwyywwoDDDowwyywwyywo......',
  '....owyywwyywwoDDDowwyywwyywo......',
  '....owwwwwwwwwoDDDowwwwwwwwwo......',
  '...ossssssssssossssossssssssso.....',
];

export function picture(r: Rect, rows: readonly string[], x: number, y: number, colors: Readonly<Record<string, string>>) {
  rows.forEach((row, dy) => {
    for (let a = 0, b; a < row.length; a = b) {
      for (b = a + 1; row[b] === row[a]; ) b++;
      const color = colors[row[a]!];
      if (color) r(color, x + a, y + dy, b - a);
    }
  });
}

/** The same picture every time: chance with a fixed start. */
export function chance(seed: number): () => number {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

export function brush(canvas: HTMLCanvasElement, width: number, height: number): Rect {
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext('2d')!;
  return (color, x, y, w = 1, h = 1) => {
    g.fillStyle = color;
    g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  };
}

/** Lit from the left, with a crooked ridge between light and shade, and snow that runs down in tongues. */
function peak(r: Rect, x: number, top: number, wide: number, foot: number, color: string, shade: string, snow = 0) {
  for (let y = top, ridge = 0; y < foot; y++) {
    const half = Math.round((((y - top) / (foot - top)) * wide) / 2) + 1;
    ridge += [0, 1, 1, 0, -1, 1][(y - top) % 6]!;
    const from = Math.min(half - 1, ridge);
    r(color, x - half, y, half * 2);
    r(shade, x + from, y, half - from);
    if (y - top >= snow) continue;
    const ragged = y - top > snow - 4 ? (y - top - snow + 4) * 2 : 0;
    r(CLOUD, x - half, y, Math.max(0, half + from - ragged));
    r('#c9dfee', x + from, y, Math.max(0, half - from - ragged));
  }
}

export function sky(r: Rect, width: number, foot: number) {
  r(SKY, 0, 0, width, foot);
  // The air gets lighter toward the land, in bands that melt into each other.
  ['#9ad2e9', '#aadbec', HAZE].forEach((band, i) => {
    const y = foot - 34 + i * 10;
    r(band, 0, y, width, foot - y);
    for (let x = i % 2; x < width; x += 2) r(band, x, y - 1);
    for (let x = i % 2; x < width; x += 4) r(band, x, y - 2);
  });
  for (let x = 60, i = 0; x < width + 40; x += 105 + ((i * 29) % 23), i++) peak(r, x, foot - 27 - ((i * 7) % 8), 84 + ((i * 17) % 38), foot, '#86b0cd', '#719dbf', 11 + ((i * 7) % 5));
  for (let x = 14, i = 0; x < width + 40; x += 61 + ((i * 31) % 47), i++) peak(r, x, foot - 13 - ((i * 5) % 9), 54 + ((i * 11) % 27), foot, '#6a98b8', '#5885a8');
}

/** A round head of leaves: lit from above on the left, dark below, with a ragged edge. */
function leaves(r: Rect, x: number, y: number, w: number, h: number, [light, middle, dark, line]: Tones) {
  for (let i = 0; i < h; i++) {
    const at = (i + 0.5) / (h / 2) - 1;
    const half = Math.max(1, Math.round(Math.sqrt(1 - at * at) * (w / 2)) - ((i * 5 + w) % 3 === 0 ? 1 : 0));
    const mid = x + w / 2;
    r(line, mid - half - 1, y + i, half * 2 + 2);
    if (i === 0 || i === h - 1) continue;
    r(i > h * 0.62 ? dark : middle, mid - half, y + i, half * 2);
    if (i <= h * 0.62) r(dark, mid + half - 1 - (i % 2), y + i, 1 + (i % 2));
    if (i < h * 0.55) r(light, mid - half + 1 + (i % 2), y + i, Math.max(1, half - 1 - (i % 3)));
  }
  r(dark, x + w * 0.35, y + h * 0.5, 2);
  r(light, x + w * 0.5, y + h * 0.66, 2);
}

function tree(r: Rect, x: number, foot: number, size: number, tones: Tones) {
  const w = 8 + size * 2;
  const h = 8 + size * 2;
  r(tones[3], x - 1, foot - 5, 4, 5);
  r(TRUNK, x, foot - 5, 2, 5);
  leaves(r, x + 1 - w / 2, foot - 4 - h, w, h, tones);
}

export function pine(r: Rect, x: number, foot: number, size: number) {
  const tiers = 2 + size;
  r('#3a2a30', x - 1, foot - 3, 3, 3);
  for (let t = 0; t < tiers; t++) {
    const y = foot - 7 - (tiers - 1 - t) * 4;
    const most = 2 + t + (size > 1 ? 1 : 0);
    for (let i = 0; i < 5; i++) {
      const half = Math.round(((i + 1) / 5) * most);
      r('#173a3c', x - half - 1, y + i, half * 2 + 3);
      r('#2f7264', x - half, y + i, half * 2 + 1);
      r('#1f5450', x + 1, y + i, half);
      if (i < 3) r(SNOW, x - half, y + i, half + (i === 0 ? 1 : 0));
      if (i === 3) r('#cfe2ee', x - half, y + i, Math.max(1, half - 1));
    }
  }
}

function bush(r: Rect, x: number, foot: number, tones: Tones, land: number) {
  leaves(r, x, foot - 6, 8, 6, tones);
  leaves(r, x + 6, foot - 5, 6, 5, tones);
  if (land === SNOWY) r(SNOW, x + 2, foot - 6, 5, 2);
  else if (land === SHORE) for (const [a, b] of [[3, 3], [6, 4], [8, 2]] as const) r('#f7c9d0', x + a, foot - b);
}

function rock(r: Rect, x: number, foot: number, land: number) {
  r(INK, x + 1, foot - 5, 6, 5);
  r(INK, x, foot - 3, 9, 3);
  r('#9aa3b5', x + 1, foot - 3, 7, 2);
  r('#9aa3b5', x + 2, foot - 4, 4);
  r(land === SNOWY ? SNOW : '#c9cfda', x + 2, foot - 4, 3, 1);
  r('#6f7890', x + 5, foot - 3, 3, 2);
}

/** A stone lantern, lit. */
function lantern(r: Rect, x: number, foot: number) {
  r(INK, x, foot - 11, 7, 3);
  r('#8b93a6', x + 1, foot - 11, 5);
  r(INK, x + 1, foot - 8, 5, 4);
  r('#ffd97a', x + 2, foot - 8, 3, 3);
  r(INK, x + 2, foot - 4, 3, 3);
  r('#8b93a6', x + 3, foot - 4, 1, 3);
  r(INK, x + 1, foot - 1, 5);
}

function house(r: Rect, x: number, foot: number, [roof, shade]: readonly [string, string]) {
  picture(r, HOUSE, x, foot - HOUSE.length, { o: INK, r: roof, R: shade, w: '#f9eed6', s: '#d9c6a0', b: '#9fdcee', B: '#5fb2d0', D: '#8a5a3a', d: '#ffd97a', c: '#b67d4d' });
}

/** A few things that grow together, and bare ground beside them. */
export function ground(r: Rect, width: number, top: number, high: number, land: number, rnd: () => number) {
  const [color, light, dark] = LANDS[land]!;
  r(color, 0, top, width, high);
  for (let x = rnd() * 20; x < width; x += 24 + rnd() * 50) {
    const [w, y] = [12 + rnd() * 26, top + 2 + rnd() * (high - 6)];
    r(light, x, y, w, 2);
    r(light, x + 3, y - 1, w * 0.6);
    r(light, x + w * 0.3, y + 2, w * 0.5);
  }
  for (let n = 0; n < width / 9; n++) {
    const [x, y] = [rnd() * width, top + 3 + rnd() * (high - 6)];
    r(dark, x, y);
    r(dark, x + 1, y + 1);
    r(dark, x + 2, y - 1, 1, 2);
  }
}

const PETALS = [['#ffffff', '#f7c9d0', '#ffd23f'], ['#c8452f', '#ffd97a', '#97301f'], ['#a9c4d6', '#ffffff', '#8fb0c8']] as const;

function grow(r: Rect, { width, rows, stream, from }: Land, i: number, rnd: () => number) {
  const { xs, y, land } = rows[i]!;
  const foot = y - 5;
  const [first, last] = [Math.min(...xs), Math.max(...xs)];
  const clear = (x: number, w: number) => x + w < stream - 9 || x > stream + 9;
  const plant = (x: number, size: number, n: number) => {
    if (land === SNOWY) pine(r, x, foot + (n % 3) - 1, Math.min(2, size));
    else if (land === SHORE && n % 5 < 2) picture(r, PALM, x - 7, foot - 16 + (n % 2), { g: GREEN[1], l: GREEN[0], o: GREEN[3], T: '#a8714a', t: TRUNK });
    else tree(r, x, foot + (n % 3) - 1, size, land === SHORE ? GREEN : [RED, ORANGE, GOLD, RED][n % 4]!);
  };
  // Woods beyond both ends of the path.
  for (let x = 2 + rnd() * 8; x < width; x += 11 + rnd() * 13) {
    if ((x < first - 24 || x > last + 24) && clear(x - 8, 16)) plant(x, Math.floor(rnd() * 3), Math.floor(rnd() * 20));
  }
  // Between the signs something else each time, and sometimes nothing.
  const gaps = Array.from({ length: Math.round((last - first) / STEP) }, (_, k) => first + (k + 0.5) * STEP).filter((x) => Math.abs(x - stream) > 3);
  const order = [0, 4, 1, 3, 6, 2, 0, 5, 1, 7, 3];
  gaps.forEach((x, k) => {
    const what = order[(k + i * 4 + from) % order.length]!;
    if (what === 0) {
      plant(x - 4, 2, k);
      plant(x + 6, 0, k + 2);
    } else if (what === 1) bush(r, x - 7, foot, land === SHORE ? GREEN : land === SNOWY ? ['#cfe2ee', '#2f7264', '#1f5450', '#173a3c'] : GOLD, land);
    else if (what === 2) lantern(r, x - 3, foot);
    else if (what === 3) plant(x, 1, k + 1);
    else if (what === 4) house(r, x - 8, foot, land === SNOWY ? [SNOW, '#c9dfee'] : k % 2 ? ['#5d8cc9', '#3f6fae'] : ['#e0645a', '#c9483d']);
    else if (what === 5) rock(r, x - 5, foot, land);
    else if (what === 6) {
      plant(x - 6, 0, k + 1);
      plant(x + 3, 1, k + 3);
    }
  });
  // Flowers, fallen leaves or snow on the near side of the path.
  const petals = PETALS[land]!;
  for (let x = rnd() * 30; x < width; x += 17 + rnd() * 40)
    if (clear(x, 6)) [0, 3, 5].forEach((dx, n) => r(petals[n]!, x + dx, y + 6 + ((n * 2 + Math.round(x)) % 3)));
}

/** A wall of rock in rounded blocks, with grass hanging over the edge. */
function cliff(r: Rect, width: number, top: number, high: number, land: number, rnd: () => number) {
  const [color, , dark, , , wall, shade, light] = LANDS[land]!;
  r(shade, 0, top, width, high);
  for (let row = 0; row * 7 < high; row++) {
    for (let x = -rnd() * 8; x < width; ) {
      const w = 6 + Math.floor(rnd() * 8);
      const h = Math.min(6, high - row * 7);
      r(wall, x, top + row * 7, w - 1, h);
      r(light, x + 1, top + row * 7, w - 3);
      r(light, x, top + row * 7 + 1, 1, Math.max(0, h - 3));
      if (rnd() > 0.6) r(shade, x + 2 + rnd() * (w - 5), top + row * 7 + 3, 2);
      x += w;
    }
  }
  for (let x = 0; x < width; ) {
    const [w, h] = [3 + Math.floor(rnd() * 5), 1 + Math.floor(rnd() * 4)];
    r(dark, x, top, w, h + 1);
    r(color, x, top, w - 1, h);
    x += w;
  }
}

function path(r: Rect, a: number, b: number, y: number, land: number, rnd: () => number) {
  const [, , dark, way, edge] = LANDS[land]!;
  r(dark, a, y - 4, b - a, 9);
  r(way, a, y - 3, b - a, 7);
  r(way, a - 2, y - 2, b - a + 4, 5);
  for (let x = a; x < b; x += 3 + rnd() * 9) r(rnd() > 0.5 ? dark : way, x, rnd() > 0.5 ? y - 4 : y + 4, 2 + rnd() * 3);
  for (let n = 0; n < (b - a) / 8; n++) r(edge, a + 2 + rnd() * (b - a - 6), y - 2 + rnd() * 5, 1 + rnd() * 2);
}

export function drawLand(canvas: HTMLCanvasElement, land: Land) {
  const { width, height, rows, from, temple, stream } = land;
  const r = brush(canvas, width, height);
  const rnd = chance(7);
  const top = rows.at(-1)!;
  sky(r, width, top.y - 10);
  for (let i = rows.length - 1; i >= 0; i--) {
    const { xs, y, land: kind } = rows[i]!;
    ground(r, width, y - 13, 24, kind, rnd);
    if (i === rows.length - 1) {
      // The far edge of the last terrace rolls.
      for (let x = 0; x < width; x += 9 + rnd() * 20) r(LANDS[kind]![0], x, y - 14, 5 + rnd() * 12);
    }
    const ends = [...xs, ...(temple && i === rows.length - 1 ? [temple.x] : [])];
    if (i > 0 || from > 0) cliff(r, width, y + 11, i > 0 ? 16 : FOOT - 2, kind, rnd);
    const [deep, lightWater] = kind === SNOWY ? ['#8fc3dc', '#d5ecf5'] : [SEA, WAVE];
    const foot = i > 0 ? TERRACE - 13 : 5 + FOOT;
    r(INK, stream - 5, y - 13, 10, 13 + foot);
    r(deep, stream - 4, y - 13, 8, 13 + foot);
    r(lightWater, stream - 4, y - 13, 1, 13 + foot);
    path(r, Math.min(...ends) - 12, Math.max(...ends) + 12, y, kind, rnd);
    // Planks over the stream.
    r(INK, stream - 7, y - 5, 14, 11);
    for (let n = 0; n < 6; n++) r(n % 2 ? '#b67d4d' : '#cf9a63', stream - 6 + n * 2, y - 4, 2, 8);
    r('#87553a', stream - 7, y + 4, 14);
    grow(r, land, i, rnd);
  }
  // The sea under the lowest terrace.
  const shore = rows[0]!.y + 11 + (from > 0 ? FOOT - 2 : 0);
  if (from === 0) {
    r('#f3dc9c', 0, shore - 1, width, 3);
    for (let x = 0; x < width; x += 5 + rnd() * 9) r('#f3dc9c', x, shore + 2, 3 + rnd() * 5);
  }
  const water = shore + (from > 0 ? 0 : 3);
  r(SEA, 0, water, width, height - water);
  for (let x = 0; x < width; x += 4 + rnd() * 9) r(CLOUD, x, water, 2 + rnd() * 6);
  // Steps up to the next terrace, at the end where the path turns.
  rows.slice(1).forEach((up, i) => {
    const [x, head, foot] = [up.xs[0]! - 7, up.y + 4, rows[i]!.y - 3];
    r(INK, x - 1, head, 16, foot - head);
    r('#8a7a63', x, head, 14, foot - head);
    for (let y = head; y < foot; y += 4) {
      r('#f3e3b8', x + 2, y, 10, 2);
      r('#cdb487', x + 2, y + 2, 10);
    }
    r('#c9b894', x, head, 1, foot - head);
  });
  if (!temple) return;
  const { x, y } = temple;
  const left = Math.round(x - TEMPLE[0]!.length / 2);
  peak(r, x, y + 16, 92, y + 29, SNOW, '#c9dfee');
  picture(r, TEMPLE, left, y + 27 - TEMPLE.length, { o: INK, r: '#c33b40', R: '#8f2530', w: '#f9eed6', y: '#ffd23f', D: '#6b3a30', s: '#b9b4a6' });
}

function cloud(r: Rect, x: number, y: number, size: number) {
  const w = 18 + size * 8;
  r('#cfe8f2', x + 1, y + 5 + size, w - 2, 2);
  r(CLOUD, x, y + 3 + size, w, 2);
  r(CLOUD, x + 3, y + 1 + size, w - 8, 3);
  r(CLOUD, x + 6, y, 6 + size * 3, 3);
  r(CLOUD, x + w - 11, y + size, 6, 3);
}

/** How long one picture of the moving things stays, in ms. Slow and in steps, like the games this looks like. */
export const BEAT = 180;

/** What moves, at beat `n`: clouds, water, smoke, a bird, and whatever falls or flies on each land. */
export function drawLife(canvas: HTMLCanvasElement, { width, height, rows, stream, from }: Land, n: number) {
  if (canvas.width !== width || canvas.height !== height) brush(canvas, width, height);
  const g = canvas.getContext('2d')!;
  g.clearRect(0, 0, width, height);
  const r: Rect = (color, x, y, w = 1, h = 1) => {
    g.fillStyle = color;
    g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  };
  const foot = rows.at(-1)!.y - 10;
  const round = width + 60;
  for (let i = 0; i < Math.max(2, width / 120); i++) cloud(r, ((i * 137 + 30 + n / (7 + (i % 3) * 3)) % round) - 40, foot - 38 - ((i * 13) % 16), i % 3);
  const bird = ((n * 1.5) % (width * 3)) - 20;
  if (bird < width) for (const [dx, dy] of [[0, 0], [9, 4], [-8, 5]] as const) {
    const up = (n + dx) % 4 < 2 ? 1 : 0;
    r(INK, bird + dx, foot - 26 + dy - up, 2);
    r(INK, bird + dx + 2, foot - 25 + dy - up, 1);
    r(INK, bird + dx + 3, foot - 26 + dy - up, 2);
  }
  rows.forEach(({ y, land }, i) => {
    const high = i > 0 ? TERRACE : 27;
    for (let k = 0; k < 7; k++) {
      const at = (k * 11 + n * 2) % high;
      // Not over the bridge.
      if (at < 8 || at > 18) r(CLOUD, stream - 3 + ((k * 5) % 6), y - 13 + at, 1, 3);
    }
    if (i > 0) for (let k = 0; k < 5; k++) r(CLOUD, stream - 6 + ((k * 3 + n) % 11), y + 25 + ((k + n) % 2), 2);
    for (let k = 0; k < width / 60; k++) {
      const t = n + k * 37;
      const x = (k * 61 + i * 23) % width;
      if (land === SNOWY) r(SNOW, (x + Math.round(Math.sin(t / 9) * 4) + width) % width, y - 30 + (t % 40), 1 + (k % 2));
      else if (land !== SHORE) r(k % 2 ? '#c8452f' : '#ffd97a', (x + (t % 38) * 0.6) % width, y - 26 + (t % 38), 2 - (t % 2));
      else if (k % 3 === 0) {
        const [bx, by] = [(x + Math.sin(t / 11) * 14 + width) % width, y - 10 + Math.sin(t / 5) * 5];
        r(SNOW, bx, by, t % 2 ? 3 : 1);
        r('#f0a04b', bx + 1, by);
      }
    }
  });
  const water = rows[0]!.y + 14 + (from > 0 ? 3 : 0);
  for (let x = 0, k = 0; x < width; x += 23 + ((k * 7) % 19), k++) if ((k * 3 + Math.floor(n / 5)) % 4) r(WAVE, x + (Math.floor(n / 5 + k) % 3), water + 3 + ((k * 2) % 5), 5 + (k % 3));
}

/** Trees of a land along a road that runs from edge to edge (stage 154). */
export function trees(r: Rect, width: number, foot: number, land: number, from: number) {
  for (let x = from, i = 0; x < width; x += 32 + ((i * 13) % 23), i++) {
    const size = 1 + ((i * 7) % 3 === 0 ? 1 : 0);
    if (land === SNOWY) pine(r, x, foot, size);
    else tree(r, x, foot, size, land === SHORE ? GREEN : [RED, ORANGE, GOLD][i % 3]!);
  }
}

/** The strip of sky and land at the top of every other page. Trees stand only where no words do, outside `free`. */
export function drawHorizon(canvas: HTMLCanvasElement, width: number, height: number, land: number, side: number) {
  const r = brush(canvas, width, height);
  const rnd = chance(11);
  sky(r, width, height - 5);
  // Words stand on this sky: the far mountains fade into it.
  const g = canvas.getContext('2d')!;
  g.fillStyle = 'rgb(185 224 234 / 0.6)';
  g.fillRect(0, 0, width, height - 5);
  ground(r, width, height - 6, 6, land, rnd);
  for (let x = 5; x < width; x += 9 + rnd() * 12) {
    if (x > side - 14 && x < width - side + 10) continue;
    const size = Math.floor(rnd() * 3);
    if (land === SNOWY) pine(r, x, height - 3, Math.min(size, 1));
    else tree(r, x, height - 3, size, land === SHORE ? GREEN : [RED, ORANGE, GOLD][Math.floor(rnd() * 3)]!);
  }
}

/** Tiles are this many pixels wide and high. */
export const TILE = 96;

/** Open sea, for the page under the map. */
export function seaTile(): string {
  const canvas = document.createElement('canvas');
  const r = brush(canvas, TILE, TILE);
  const rnd = chance(5);
  r(SEA, 0, 0, TILE, TILE);
  for (let n = 0; n < 9; n++) {
    const [x, y, w] = [rnd() * 76, 4 + n * 10 + rnd() * 4, 5 + rnd() * 9];
    r('#6cc4db', x, y, w);
    r('#6cc4db', x + 2, y - 1, w - 4);
    if (n % 3 === 0) r(WAVE, x + 3, y - 1, w - 6);
    r('#44a5c3', x + 4, y + 2, w);
  }
  return canvas.toDataURL();
}

/** The ground under every other page, as a tile: quiet, because some words stand on it. */
export function groundTile(land: number): string {
  const canvas = document.createElement('canvas');
  const [color, light, dark, petal] = ([['#cfe5b4', '#d9ecc0', '#b3d397', '#fffdf2'], ['#f3deaf', '#f8e8c2', '#e3c48b', '#e0915c'], ['#e6f0f5', '#f3f8fa', '#cadce7', '#fffdf2']] as const)[land]!;
  const r = brush(canvas, TILE, TILE);
  const rnd = chance(23 + land);
  r(color, 0, 0, TILE, TILE);
  for (let n = 0; n < 5; n++) {
    const [x, y, w] = [6 + rnd() * 50, 6 + rnd() * 80, 14 + rnd() * 18];
    r(light, x, y, w, 3);
    r(light, x + 4, y - 1, w - 9);
    r(light, x + 3, y + 3, w - 8);
  }
  for (let n = 0; n < 9; n++) {
    const [x, y] = [4 + rnd() * 86, 4 + rnd() * 86];
    r(dark, x, y, 1, 2);
    r(dark, x + 1, y + 2);
    r(dark, x + 2, y - 1, 1, 3);
    r(dark, x + 4, y + 1, 1, 2);
  }
  for (let n = 0; n < 3; n++) {
    const [x, y] = [4 + rnd() * 86, 4 + rnd() * 86];
    r(petal, x, y - 1, 1, 3);
    r(petal, x - 1, y, 3);
    r(dark, x, y);
  }
  return canvas.toDataURL();
}
