import type { Key } from '../core/types';
import type { KeyRange } from '../core/coach';

export interface KeyChipsProps {
  keys: readonly Key[];
  /** Index of the key being replayed (0-based), if any. */
  current?: number;
  highlight?: KeyRange;
  testId?: string;
}

export function KeyChips({ keys, current, highlight, testId }: KeyChipsProps) {
  return (
    <ol className="key-chips" data-testid={testId}>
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
