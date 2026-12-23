/**
 * The string an i" or a" takes on a line, as [start, end): a port of Vim's current_quote.
 * a" also takes the spaces after the string, or those before it when there are none after.
 * Null when there is no string, and then Vim gives the command up.
 */
export function quoteObject(line: string, ch: number, quote: string, around: boolean): [number, number] | null {
  const next = (from: number) => {
    for (let i = from; i < line.length; i++) {
      if (line[i] === '\\') i++;
      else if (line[i] === quote) return i;
    }
    return -1;
  };
  const previous = (from: number) => {
    for (let i = from - 1; i >= 0; i--) if (line[i] === quote && line[i - 1] !== '\\') return i;
    return -1;
  };
  let first: number;
  let last: number;
  if (line[ch] === quote) {
    // On a quote: count pairs from the line start to know whether it opens or closes a string.
    first = next(0);
    last = next(first + 1);
    while (last !== -1 && last < ch) {
      first = next(last + 1);
      last = next(first + 1);
    }
    if (first === -1 || first > ch) return null;
  } else {
    first = previous(ch);
    if (first === -1) first = next(ch);
    if (first === -1) return null;
    last = next(first + 1);
  }
  if (last === -1) return null;
  if (!around) return [first + 1, last];
  let end = last + 1;
  while (/\s/.test(line[end] ?? '')) end++;
  if (end === last + 1) while (first > 0 && /\s/.test(line[first - 1]!)) first--;
  return [first, end];
}
