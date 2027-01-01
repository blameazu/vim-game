import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { drawScene } from './scenes';

/**
 * The place the player chose, with the monk standing in it. Sizes are in pixels of the picture.
 * The height is the least: beside longer words the picture is drawn taller, never stretched.
 */
export function Stage({ dojo, width, height, scale, testId, children }: { dojo: string; width: number; height: number; scale: number; testId: string; children: ReactNode }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [room, setRoom] = useState(height);
  useLayoutEffect(() => {
    const stage = canvas.current!.parentElement!;
    const watch = new ResizeObserver(() => setRoom(Math.max(height, Math.ceil(stage.clientHeight / scale))));
    watch.observe(stage);
    return () => watch.disconnect();
  }, [height, scale]);
  useLayoutEffect(() => drawScene(canvas.current!, dojo, width, room), [dojo, width, room]);
  return (
    <div className={`dojo-stage dojo-${dojo}`} style={{ '--px': `${scale}px`, width: width * scale, minHeight: height * scale } as CSSProperties} data-testid={testId}>
      <canvas ref={canvas} aria-hidden="true" style={{ width: width * scale, height: room * scale }} />
      {children}
    </div>
  );
}
