import { Pos } from './shared';

/* eslint-disable @typescript-eslint/no-explicit-any */

/**
 * Searching backward, Vim takes the last match that starts before the cursor, also one the cursor stands in.
 * codemirror-vim cut the text off at the cursor and went on to the match before. `cursor` searches from `pos`,
 * and `again` starts a new search at the top.
 */
export function searchBack(cm: any, cursor: any, pos: any, again: () => any): any {
  const { find, from, to } = cursor;
  let back: { from: any; to: any } | null = null;
  let limit: number = pos.ch === undefined || pos.ch === Number.MAX_VALUE ? Infinity : cm.indexFromPos(pos);
  cursor.find = function (backward: boolean) {
    if (!backward) {
      back = null;
      return find.call(this, false);
    }
    back = null;
    const all = again();
    for (let match = all.find(false); match; match = all.find(false)) {
      const start = all.from();
      if (cm.indexFromPos(start) >= limit) break;
      back = { from: new Pos(start.line, start.ch), to: all.to() };
    }
    if (back) limit = cm.indexFromPos(back.from);
    return !!back;
  };
  cursor.from = () => (back ? back.from : from.call(cursor));
  cursor.to = () => (back ? back.to : to.call(cursor));
  return cursor;
}

/**
 * Outside a character class, a backslash before a plain symbol goes: `\-` becomes `-`, `\<` becomes `<`.
 * A lone `]` gets one. It is the same match, and valid with the `u` flag, which rejects the other forms.
 */
export function dropNeedlessEscapes(source: string): string {
  let out = '';
  let inClass = false;
  for (let i = 0; i < source.length; i++) {
    const c = source[i]!;
    if (c === '\\') {
      const next = source[i + 1] ?? '';
      out += !inClass && /[^\w\s^$\\.*+?()[\]{}|/]/.test(next) ? next : c + next;
      i++;
    } else if (c === ']' && !inClass) {
      // A lone ] is itself, but the `u` flag wants it escaped.
      out += '\\]';
    } else {
      if (c === '[') inClass = true;
      else if (c === ']') inClass = false;
      out += c;
    }
  }
  return out;
}
