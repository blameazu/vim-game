/// <reference types="node" />
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import fontverter from 'fontverter';
import subsetFont from 'subset-font';
import { chineseOutlineModule } from '../levels/outlineOf';
import type { Face } from './faces';
import first from './first.json';

/** Chinese characters and their punctuation start here; everything before it is letters and signs. */
const HAN = 0x2e80;
export const isHan = (c: string) => c.codePointAt(0)! >= HAN;

/** What a Chinese text is made of. Libraries also have the ends of character ranges in them, which are no text. */
export const isText = (c: string) => /[\u3001-\u301f\u3105-\u3129\u4e00-\u9fa5\uff01-\uff5e]/.test(c);

/** Every character of a source text, those written as an escape too. */
export function charsOf(text: string): Set<string> {
  const plain = text.replace(/\\u\{([0-9a-f]+)\}|\\u([0-9a-f]{4})/gi, (_, a?: string, b?: string) => {
    const code = parseInt((a ?? b)!, 16);
    return code > 0x10ffff ? '' : String.fromCodePoint(code);
  });
  // A lone half of a pair comes from a search pattern, never from a text.
  return new Set([...plain].filter((c) => !/\p{C}/u.test(c)));
}

/** The files with texts: all of the game's code but its tests and this folder. */
function sources(dir = 'src'): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((f) => {
    const path = join(dir, f.name);
    if (f.isDirectory()) return path.endsWith('fonts') ? [] : sources(path);
    return /\.tsx?$/.test(f.name) && !/\.test\.|\.d\.ts$/.test(f.name) ? [path] : [];
  });
}

export interface Part {
  /** latin, home, start, levels, or rest1, rest2 and so on. */
  name: string;
  chars: string;
  /** For `unicode-range`: the browser downloads a part only when the page shows a character in it. */
  range: string;
}

const hex = (n: number) => n.toString(16).toUpperCase();
export function rangeOf(chars: Iterable<string>): string {
  const codes = [...chars].map((c) => c.codePointAt(0)!).sort((a, b) => a - b);
  const runs: [number, number][] = [];
  for (const n of codes) {
    const last = runs.at(-1);
    if (last && n <= last[1] + 1) last[1] = n;
    else runs.push([n, n]);
  }
  return runs.map(([a, b]) => `U+${hex(a)}${a === b ? '' : `-${hex(b)}`}`).join(',');
}

/** How many characters a piece of the rest has: about 25 KB in most typefaces. */
const PIECE = 120;

/**
 * Who needs which characters. `seen` is what a new player meets first (first.json). It only decides in which part a
 * character goes: a character that is not listed is in "rest", so an old list makes a page a little slower, never wrong.
 */
export function partsOf(all: Set<string>, besideLevels: Map<string, number>, seen: { home: string; start: string }): Part[] {
  const han = new Set([...all].filter(isHan));
  const take = (wanted: Iterable<string>) => [...new Set(wanted)].filter((c) => han.delete(c)).sort().join('');
  const latin = [...Array.from({ length: 0x5f }, (_, i) => String.fromCharCode(0x20 + i)), ...[...all].filter((c) => c > '~' && !isHan(c)).sort()].join('');
  const home = take(seen.home);
  const start = take(seen.start);
  const levels = take([...han].filter((c) => !besideLevels.has(c)));
  // The rest in pieces, the most used first: one rare character on a page must not cost all of them.
  const often = [...han].sort((a, b) => besideLevels.get(b)! - besideLevels.get(a)! || (a < b ? -1 : 1));
  const rest = Array.from({ length: Math.ceil(often.length / PIECE) }, (_, i) => take(often.slice(i * PIECE, (i + 1) * PIECE)));
  const parts: Part[] = [
    { name: 'latin', chars: latin, range: `U+0-${hex(HAN - 1)}` },
    // Each part names its characters one by one: a range over all of Chinese would load that part for a player's name,
    // and together with every other part that is loaded ahead (ahead.ts).
    ...rest.map((chars, i) => ({ name: `rest${i + 1}`, chars, range: rangeOf(chars) })),
    { name: 'levels', chars: levels, range: rangeOf(levels) },
    { name: 'start', chars: start, range: rangeOf(start) },
    { name: 'home', chars: home, range: rangeOf(home) },
  ];
  return parts.filter((p) => p.chars);
}

export function parts(): Part[] {
  const texts = sources().map((f) => ({ f: f.replaceAll('\\', '/'), text: readFileSync(f, 'utf8') }));
  const all = new Set(texts.flatMap((t) => [...charsOf(t.text)]));
  const besideLevels = new Map<string, number>();
  // The pages for search engines (src/site/) are not in the game: a character only they have must not make home or a level wait.
  const others = [...texts.filter((t) => !t.f.endsWith('i18n/zh-TW-levels.ts') && !t.f.includes('/site/')).map((t) => t.text), chineseOutlineModule()];
  for (const c of others.join('')) if (isHan(c)) besideLevels.set(c, (besideLevels.get(c) ?? 0) + 1);
  return partsOf(all, besideLevels, first);
}

/** The characters a typeface can draw, from its table of characters. */
export async function drawnBy(font: Buffer): Promise<Set<string>> {
  const f = await fontverter.convert(font, 'truetype');
  const table = Array.from({ length: f.readUInt16BE(4) }, (_, i) => 12 + i * 16).find((at) => f.toString('latin1', at, at + 4) === 'cmap');
  if (table === undefined) throw new Error('This typeface has no table of characters.');
  const cmap = f.readUInt32BE(table + 8);
  const found = new Set<string>();
  const add = (code: number, glyph: number) => glyph && found.add(String.fromCodePoint(code));
  for (let i = 0; i < f.readUInt16BE(cmap + 2); i++) {
    const at = cmap + f.readUInt32BE(cmap + 4 + i * 8 + 4);
    const format = f.readUInt16BE(at);
    if (format === 12) {
      for (let g = 0; g < f.readUInt32BE(at + 12); g++) {
        const [from, to, glyph] = [0, 4, 8].map((n) => f.readUInt32BE(at + 16 + g * 12 + n)) as [number, number, number];
        for (let c = from; c <= to; c++) add(c, glyph + c - from);
      }
    } else if (format === 4) {
      const size = f.readUInt16BE(at + 6);
      for (let s = 0; s < size; s += 2) {
        const [to, from, delta] = [14, 16 + size, 16 + size * 2].map((n) => f.readUInt16BE(at + n + s)) as [number, number, number];
        const offsetAt = at + 16 + size * 3 + s;
        const offset = f.readUInt16BE(offsetAt);
        for (let c = from; c <= to && c < 0xffff; c++) {
          const glyph = offset ? f.readUInt16BE(offsetAt + offset + (c - from) * 2) : c;
          add(c, glyph && (glyph + delta) & 0xffff);
        }
      }
    }
  }
  return found;
}

/** A cut file stays here, so that only a changed text or typeface costs time. */
const CACHE = 'node_modules/.cache/fonts';

const slug = (family: string) => family.toLowerCase().replace(/[^a-z0-9]+/g, '-');

/** Without the letters that the build adds and the ending. */
export const nameOf = (face: Face, part: string) => `${slug(face.family)}${face.weight ? `-${face.weight.split(' ')[0]}` : ''}-${part}`;

export async function cut(face: Face, part: Part, folder = 'src/fonts'): Promise<string> {
  const whole = readFileSync(join(folder, face.file));
  const key = createHash('sha256').update(whole).update(JSON.stringify([part.chars, face.axes, 1])).digest('hex').slice(0, 16);
  const file = join(CACHE, key, `${nameOf(face, part.name)}.woff2`);
  if (!existsSync(file)) {
    const small = await subsetFont(whole, part.chars, {
      targetFormat: 'woff2',
      keepFeatures: ['kern', 'liga', 'palt', 'tnum'],
      // The licence asks that every copy names its makers and itself.
      preserveNameIds: [0, 13, 14],
      ...(face.axes ? { variationAxes: face.axes } : {}),
    });
    mkdirSync(join(CACHE, key), { recursive: true });
    // Two builds may run at the same time: neither may read half a file.
    writeFileSync(`${file}.${process.pid}`, small);
    renameSync(`${file}.${process.pid}`, file);
  }
  return file.replaceAll('\\', '/');
}

const rule = (lines: Record<string, string | undefined>) =>
  `@font-face{${Object.entries(lines).filter(([, v]) => v).map(([k, v]) => `${k}:${v}`).join(';')}}`;

/** Arial, or what stands for it, as wide as the typeface: English shows in it until the typeface is there. */
const fallback = (face: Face) =>
  face.widthOfArial
    ? [rule({
        'font-family': `'${face.family} Fallback'`,
        src: "local('Arial'),local('Liberation Sans')",
        'font-weight': face.weight,
        'size-adjust': `${face.widthOfArial}%`,
        'unicode-range': `U+0-${hex(HAN - 1)}`,
      })]
    : [];

/** The rules for the built game. */
export async function builtCss(faces: Face[]): Promise<string> {
  const list = parts();
  const rules = await Promise.all(faces.flatMap((face) =>
    list.map(async (part) => rule({
      'font-family': `'${face.family}'`,
      src: `url('../../${await cut(face, part)}') format('woff2')`,
      'font-weight': face.weight,
      // Words show at once in the player's own typeface.
      'font-display': 'swap',
      'unicode-range': part.range,
    })),
  ));
  return [...rules, ...faces.flatMap(fallback)].join('\n');
}

/** While developing nothing is cut: a new text shows right away. */
export const devCss = (faces: Face[]): string =>
  faces.flatMap((f) => [rule({ 'font-family': `'${f.family}'`, src: `url('/src/fonts/${f.file}')`, 'font-weight': f.weight, 'font-display': 'swap' }), ...fallback(f)]).join('\n');
