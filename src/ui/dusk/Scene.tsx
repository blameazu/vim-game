import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { MAX_LIGHT, ROAD_STEPS, landOf } from '../../core/dusk';
import { HEIGHT, EDGE, FEET, drawNight, drawRoad, gapOf, placeOf } from './scene';
import { t } from './text';

export interface SceneProps {
  /** Light left right now, in ms. Asked many times a second. */
  light: () => number;
  /** Changes when light was given or taken at once: the night jumps, also while the clock stands. */
  jump: string;
  /** The clock is running: the night moves. */
  moving: boolean;
  /** The night has caught the player. */
  dark: boolean;
  road: number;
  /** Steps done on this road. */
  step: number;
  /** Steps before this road. */
  from: number;
  steps: number;
  best: number;
  /** The player, drawn in pixels this big. */
  monk?: (scale: number) => ReactNode;
}

const calm = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Little light: said with a word and a color, not only by where the night is. */
const LOW = 6_000;

/** The road, the player on it, and the night behind them. */
export function Scene({ light, jump, moving, dark, road, step, from, steps, best, monk }: SceneProps) {
  const box = useRef<HTMLDivElement>(null);
  const land = useRef<HTMLCanvasElement>(null);
  const night = useRef<HTMLCanvasElement>(null);
  const clock = useRef<HTMLSpanElement>(null);
  const [size, setSize] = useState({ scale: 3, width: 0 });
  useLayoutEffect(() => {
    const read = () => {
      const w = box.current!.clientWidth;
      const scale = w < 600 ? 2 : 3;
      setSize((was) => (was.scale === scale && was.width === Math.ceil(w / scale) ? was : { scale, width: Math.ceil(w / scale) }));
    };
    read();
    const watch = new ResizeObserver(read);
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, []);
  const { scale, width } = size;
  useEffect(() => {
    if (width > 0) drawRoad(land.current!, width, landOf(road), road);
  }, [width, road]);
  useEffect(() => {
    if (width > 0) drawNight(night.current!, width + EDGE);
  }, [width]);

  // The night and the seconds are moved by hand: drawing the whole page ten times a second would slow typing.
  useEffect(() => {
    const draw = () => {
      const left = dark ? 0 : light();
      const x = dark ? width : placeOf(step, width) - gapOf(left / MAX_LIGHT, width) - 8;
      night.current!.style.transform = `translateX(${(x - width) * scale}px)`;
      const el = clock.current!;
      const text = t.light(Math.ceil(left / 1000));
      if (el.textContent !== text) el.textContent = text;
      el.dataset.low = String(left < LOW);
    };
    draw();
    if (!moving || dark) return;
    const id = window.setInterval(draw, calm() ? 1000 : 100);
    return () => window.clearInterval(id);
  }, [light, jump, moving, dark, step, width, scale]);

  const flag = best - from;
  return (
    <div className="dusk-scene" ref={box} data-dark={dark || undefined} style={{ height: HEIGHT * scale }} data-testid="dusk-scene">
      <canvas ref={land} aria-hidden="true" style={{ width: width * scale, height: HEIGHT * scale }} />
      {flag > 0 && flag <= ROAD_STEPS && (
        <span className="dusk-flag" aria-hidden="true" style={{ left: placeOf(flag, width) * scale, top: FEET * scale }}>
          {best}
        </span>
      )}
      <canvas ref={night} aria-hidden="true" className="dusk-night" style={{ width: (width + EDGE) * scale, height: HEIGHT * scale }} />
      <div className="dusk-monk" aria-hidden="true" style={{ left: placeOf(step, width) * scale, top: FEET * scale }}>
        {monk ? monk(scale) : '@'}
      </div>
      <p className="dusk-count">
        <strong data-testid="dusk-steps">{t.steps(steps)}</strong> {best > 0 && <span data-testid="dusk-best">{t.best(best)}</span>}
      </p>
      <p className="dusk-light">
        <span ref={clock} data-testid="dusk-light" />
      </p>
    </div>
  );
}
