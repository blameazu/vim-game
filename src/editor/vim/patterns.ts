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
