import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { LevelInfo } from '../core/types';
import type { SaveData } from '../core/storage';
import { bestStars, firstUnfinished, isUnlocked } from '../core/progress';
import { pathDone } from '../core/optional';
import { strings } from '../i18n';
import { BEAT, drawHorizon, drawLand, drawLife, groundTile, layOut, seaTile, TILE, type Land } from './scenery';
import { usePrefersReducedMotion } from './usePrefersReducedMotion';

const heightOf = (selector: string, what: 'offsetHeight' | 'offsetWidth' | 'offsetTop') => document.querySelector<HTMLElement>(selector)?.[what] ?? 0;

/** The window, in whole pixels of a picture that is `scale` screen pixels per pixel. */
function usePicture() {
  const read = () => {
    const scale = innerWidth < 720 ? 2 : innerWidth > 2000 ? 4 : 3;
    return { scale, width: Math.ceil(document.documentElement.clientWidth / scale), low: innerHeight < 700, head: heightOf('.app-header', 'offsetHeight'), top: heightOf('.home', 'offsetTop') };
  };
  const [size, setSize] = useState(read);
  // Before the first paint: the header is there by then, on a phone with two lines, and any notice under it.
  useLayoutEffect(() => {
    const onResize = () => setSize((was) => (JSON.stringify(was) === JSON.stringify(read()) ? was : read()));
    onResize();
    window.addEventListener('resize', onResize);
    // A notice that comes or goes moves the page under the header.
    const watch = new ResizeObserver(onResize);
    watch.observe(document.querySelector('.app')!);
    return () => {
      window.removeEventListener('resize', onResize);
      watch.disconnect();
    };
  }, []);
  return size;
}

/** What the page under the picture is made of, in the same pixels as the picture. */
function useGround(tile: () => string, scale: number, key: unknown) {
  useLayoutEffect(() => {
    const { style } = document.body;
    style.setProperty('--ground', `url(${tile()})`);
    style.setProperty('--ground-size', `${TILE * scale}px`);
  }, [scale, key]);
}

/** The sky above every page but home, which has the whole map. */
export function Horizon({ land = 0 }: { land?: number }) {
  const { scale, width, head } = usePicture();
  const canvas = useRef<HTMLCanvasElement>(null);
  const height = Math.ceil((head + 26) / scale);
  // Trees only beside the page: the header's words need a quiet sky.
  const side = Math.round(width - heightOf('.app-header', 'offsetWidth') / scale) / 2;
  useEffect(() => drawHorizon(canvas.current!, width, height, land, side), [width, height, land, side]);
  useGround(() => groundTile(land), scale, land);
  return (
    <div className="horizon" aria-hidden="true">
      <canvas ref={canvas} style={{ width: width * scale, height: height * scale }} />
    </div>
  );
}

/** Clouds, water and the rest, while the map can be seen. A single picture for players who want nothing to move. */
function Life({ land, scale }: { land: Land; scale: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const still = usePrefersReducedMotion();
  const key = `${land.width} ${land.height} ${land.from}`;
  useEffect(() => {
    const el = canvas.current!;
    let n = 40;
    drawLife(el, land, n);
    if (still || document.documentElement.dataset.terminal === 'true') return;
    let seen = true;
    const watch = new IntersectionObserver((all) => (seen = all.at(-1)!.isIntersecting));
    watch.observe(el);
    const id = window.setInterval(() => seen && !document.hidden && drawLife(el, land, ++n), BEAT);
    return () => {
      window.clearInterval(id);
      watch.disconnect();
    };
  }, [key, still]);
  return <canvas ref={canvas} className="way-life" aria-hidden="true" style={{ width: land.width * scale, height: land.height * scale }} />;
}

/** The chapter the player stood at when the map was last on the screen, to walk from there. */
let stoodAt: number | null = null;
/** Further than this is a jump, not a walk. */
const MOST_STEPS = 3;

export interface WayMapProps {
  levels: readonly LevelInfo[];
  save: SaveData;
  /** Show a chapter in the list under the map. */
  onChapter: (chapter: number) => void;
  /** The player, standing at the chapter they are in. */
  monk?: ReactNode;
  /** What the player has done so far. */
  children?: ReactNode;
}

/** The whole path as a land to walk through: a sign for each chapter, and the player at the one to go on with. */
export function WayMap({ levels, save, onChapter, monk, children }: WayMapProps) {
  const { scale, width, low, top } = usePicture();
  const canvas = useRef<HTMLCanvasElement>(null);
  const chapters = [...new Set(levels.map((l) => l.chapter))];
  const done = pathDone(levels, save);
  const here = done ? chapters.length - 1 : chapters.indexOf(levels[firstUnfinished(levels, save)]!.chapter);
  const land = layOut(chapters.length, here, width, low ? 2 : 3, Math.ceil((top - 18) / scale));
  const key = `${land.width} ${land.height} ${land.from}`;
  useEffect(() => drawLand(canvas.current!, land), [key]);
  const at = (x: number, y: number) => ({ left: x * scale, top: y * scale });
  const wide = land.rows[0]!.xs.length;
  const spots = land.rows.flatMap((row, i) => row.xs.map((x, k) => ({ i: land.from + i * wide + k, x, y: row.y })));
  // At the end of the path, beside the temple.
  const atTemple = done && !!land.temple;
  const me = atTemple ? { x: land.temple!.x + (land.temple!.x > width / 2 ? -27 : 27), y: land.temple!.y + 28 } : spots.find((s) => s.i === here)!;
  const figure = useRef<HTMLDivElement>(null);
  const still = usePrefersReducedMotion();
  useLayoutEffect(() => {
    const from = stoodAt;
    stoodAt = here;
    if (still || atTemple || from === null || here <= from || here - from > MOST_STEPS) return;
    const way = spots.filter((s) => s.i >= from && s.i <= here);
    if (way[0]!.i !== from) return;
    figure.current?.animate(
      way.map((s) => ({ translate: `${(s.x - me.x) * scale}px ${(s.y - me.y) * scale}px`, easing: 'steps(19, end)' })),
      { duration: 900 * (way.length - 1), delay: 350, fill: 'backwards' },
    );
  }, [here]);
  useGround(seaTile, scale, 'sea');
  return (
    <div className="way">
    <nav className="way-map" aria-label={strings.select.map} data-testid="way-map" style={{ height: land.height * scale, marginTop: -top }}>
      <canvas ref={canvas} aria-hidden="true" style={{ width: width * scale, height: land.height * scale }} />
      <Life land={land} scale={scale} />
      {spots.map(({ i, x, y }) => {
        const chapter = chapters[i]!;
        const own = levels.filter((l) => l.chapter === chapter);
        const finished = own.filter((l) => save.best[l.id]).length;
        const stars = own.reduce((n, l) => n + bestStars(l, save), 0);
        const open = own.some((l) => isUnlocked(levels, levels.indexOf(l), save));
        const state = finished === own.length ? 'done' : i === here && !done ? 'here' : open ? 'open' : 'later';
        const name = `${chapter}. ${strings.chapters[chapter] ?? ''}`;
        return (
          <button
            key={chapter}
            type="button"
            className={`sign sign-${state}`}
            style={at(x, y)}
            disabled={!open}
            title={name}
            aria-label={`${name}, ${open ? strings.select.chapterMeta(finished, own.length, stars, own.length * 3) : strings.select.locked}`}
            aria-current={state === 'here' ? 'step' : undefined}
            onClick={() => onChapter(chapter)}
            data-testid={`sign-${chapter}`}
          >
            <span className="sign-face">
              {chapter}
              {stars === own.length * 3 && <span className="sign-full" aria-hidden="true" />}
            </span>
          </button>
        );
      })}
      {monk && (
        <div ref={figure} className={atTemple ? 'lead-monk lead-monk-there' : 'lead-monk'} style={{ ...at(me.x, me.y), '--px': `${scale}px` } as CSSProperties}>
          {monk}
        </div>
      )}
    </nav>
    {children && <div className="way-so-far" style={{ top: top - 14 }}>{children}</div>}
    </div>
  );
}
