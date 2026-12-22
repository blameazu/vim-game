import type { Key } from '../core/types';
import type { KeyRange } from '../core/coach';

export interface KeyChipsProps {
  keys: readonly Key[];
  /** Index of the key being replayed (0-based), if any. */
  current?: number;
  highlight?: KeyRange;
  testId?: string;
  /** The list grows while the player types: the newest key presses down. */
  live?: boolean;
}

export function KeyChips({ keys, current, highlight, testId, live }: KeyChipsProps) {
  return (
    <ol className={live ? 'key-chips key-chips-live' : 'key-chips'} data-testid={testId}>
      {keys.map((k, i) => {
        const focus = highlight && i >= highlight.from && i < highlight.to;
        const cls = ['chip', focus ? 'chip-focus' : '', i === current ? 'chip-current' : ''].join(' ').trim();
        return (
          <li key={i} className={cls} aria-current={i === current ? 'step' : undefined}>
            {k}
          </li>
        );
      })}
    </ol>
  );
}
