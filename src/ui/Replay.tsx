import { useEffect, useRef } from 'react';
import type { Key, Level } from '../core/types';
import type { KeyRange } from '../core/coach';
import { goalAt } from '../core/goals';
import type { Frame } from '../core/motions';
import { KeyChips } from './KeyChips';

export interface ReplayProps {
  level: Level;
  keys: readonly Key[];
  frames: readonly Frame[];
  /** Goals reached after each frame. */
  progress: readonly number[];
  label: string;
  /** How many keys have been replayed so far (0 = start). */
  step: number;
  highlight?: KeyRange;
  testId: string;
}

/** Text replay of recorded editor frames (text, cursor, mode). */
export function Replay({ level, keys, frames, progress, label, step, highlight, testId }: ReplayProps) {
  const i = Math.min(step, keys.length);
  const frame = frames[i] ?? frames[frames.length - 1]!;
  const done = progress[i] ?? 0;
  const insert = frame.mode === 'insert';

  // A long file is shown in a small window: keep the cursor line in the middle of it.
  const box = useRef<HTMLPreElement>(null);
  const row = frame.cursor.line;
  useEffect(() => {
    const pre = box.current;
    const line = pre?.children[row] as HTMLElement | undefined;
    if (pre && line && level.scroll) pre.scrollTop = line.offsetTop - pre.offsetTop - (pre.clientHeight - line.offsetHeight) / 2;
  }, [row, level]);

  return (
    <figure className="replay" data-testid={testId}>
      <figcaption>
        <strong>{label}</strong> <span className="dim">· {keys.length}</span>
        <span className="dim small replay-mode"> {frame.mode === 'prompt' ? 'COMMAND' : frame.mode.toUpperCase()}</span>
      </figcaption>
      <pre ref={box} className={level.scroll ? 'replay-text replay-window' : 'replay-text'} aria-hidden="true">
        {frame.text.map((line, ln) => {
          const chars = [...line, ' '];
          return (
            <div key={ln} className="replay-line">
              {chars.map((c, ch) => {
                const isCursor = ln === frame.cursor.line && ch === frame.cursor.ch && frame.mode !== 'prompt';
                const goal = level.kind === 'move' ? goalAt(level.goals, { line: ln, ch }, done) : -1;
                // The extra column after the text only shows the cursor or a target on an empty line.
                if (ch === line.length && !isCursor && goal < 0) return null;
                const status = goal < 0 ? '' : goal < done ? 'r-goal r-goal-done' : goal === done ? 'r-goal r-goal-current' : 'r-goal r-goal-later';
                const cls = [isCursor ? (insert ? 'r-cursor-insert' : 'r-cursor') : '', status].join(' ').trim();
                return cls ? (
                  <span key={ch} className={cls} data-goal={goal >= 0 ? goal + 1 : undefined}>
                    {c}
                  </span>
                ) : (
                  <span key={ch}>{c}</span>
                );
              })}
            </div>
          );
        })}
        {frame.prompt !== undefined && <div className="replay-line replay-prompt">{frame.prompt}▏</div>}
      </pre>
      <KeyChips keys={keys} current={i > 0 ? i - 1 : undefined} highlight={highlight} />
    </figure>
  );
}
