import type { Key } from './types';
import { parseKeys } from './keys';

/** Keys that are always allowed and counted (they never change the text in Normal mode). */
export const ALWAYS_ALLOWED: readonly Key[] = ['<Esc>'];

/**
 * Decides whether a key may reach the editor, based on the level's allowed commands.
 * Commands can be several keys long; a key is accepted while it can still
 * complete an allowed command.
 */
export class CommandGate {
  private readonly commands: Key[][];
  private pending: Key[] = [];

  constructor(allowed: readonly string[]) {
    this.commands = [...allowed, ...ALWAYS_ALLOWED].map(parseKeys);
  }

  feed(key: Key): 'accept' | 'block' {
    const next = [...this.pending, key];
    const matches = this.commands.filter((c) => next.every((k, i) => c[i] === k));
    if (matches.length === 0) return 'block';
    const complete = matches.some((c) => c.length === next.length);
    const longer = matches.some((c) => c.length > next.length);
    this.pending = complete && !longer ? [] : next;
    return 'accept';
  }

  reset(): void {
    this.pending = [];
  }
}
