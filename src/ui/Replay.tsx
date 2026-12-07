import { useMemo } from 'react';
import type { Key, Level } from '../core/types';
import type { KeyRange } from '../core/coach';
import { simulate } from '../core/motions';
import { KeyChips } from './KeyChips';

export interface ReplayProps {
  level: Level;
  keys: readonly Key[];
  label: string;
  /** How many keys have been replayed so far (0 = start position). */
  step: number;
  highlight?: KeyRange;
  testId: string;
}

/** Text-only replay of a key sequence, driven by the pure motion model. */
export function Replay({ level, keys, label, step, highlight, testId }: ReplayProps) {
  const frames = useMemo(() => simulate(level.text, level.start, level.goals, keys), [level, keys]);
  const i = Math.min(step, keys.length);
  const frame = frames[i]!;

  return (
    <figure className="replay" data-testid={testId}>
      <figcaption>
        <strong>{label}</strong> <span className="dim">· {keys.length}</span>
      </figcaption>
      <pre className="replay-text" aria-hidden="true">
        {level.text.map((line, ln) => (
          <div key={ln} className="replay-line">
            {line.length === 0
              ? renderChar(' ', ln === frame.pos.line, -1)
              : [...line].map((c, ch) => {
                  const goal = level.goals.findIndex((g) => g.line === ln && g.ch === ch);
                  const status = goal < 0 ? -1 : goal < frame.goalsDone ? 0 : goal === frame.goalsDone ? 1 : 2;
                  return (
                    <span key={ch}>{renderChar(c, ln === frame.pos.line && ch === frame.pos.ch, status, goal + 1)}</span>
                  );
                })}
          </div>
        ))}
      </pre>
      <KeyChips keys={keys} current={i > 0 ? i - 1 : undefined} highlight={highlight} />
    </figure>
  );
}

/** status: -1 none, 0 done, 1 current goal, 2 later goal */
function renderChar(c: string, cursor: boolean, status: number, goalNo = 0) {
  const cls = [
    cursor ? 'r-cursor' : '',
    status === 0 ? 'r-goal r-goal-done' : status === 1 ? 'r-goal r-goal-current' : status === 2 ? 'r-goal r-goal-later' : '',
  ]
    .join(' ')
    .trim();
  if (!cls) return c;
  return (
    <span className={cls} data-goal={status >= 0 ? goalNo : undefined}>
      {c}
    </span>
  );
}
