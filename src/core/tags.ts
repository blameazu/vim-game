/** HTML and XML tags, for the `it` and `at` text objects. */

export interface TagPair {
  /** Offsets of the whole start tag, `<p class="a">`. */
  open: [number, number];
  /** Offsets of the whole end tag, `</p>`. */
  close: [number, number];
}

// Vim's own pattern: a name right after `<`, up to `>`, and not closed at once with `/>`.
const TAG = /<(\/?)([^\s>/!]+)(?:\s[^>]*?)?(\/?)>/g;

/**
 * The innermost tag with a matching end around an offset, as Vim's current_tagblock finds it:
 * the start and end tags count as inside, and tags without an end (`<br>`) are skipped.
 */
export function tagAround(doc: string, offset: number): TagPair | null {
  let best: TagPair | null = null;
  const open: { name: string; at: [number, number] }[] = [];
  for (const m of doc.matchAll(TAG)) {
    const at: [number, number] = [m.index, m.index + m[0].length];
    const name = m[2]!.toLowerCase();
    if (!m[1]) {
      if (!m[3]) open.push({ name, at });
      continue;
    }
    const start = open.map((t) => t.name).lastIndexOf(name);
    if (start === -1) continue;
    const pair: TagPair = { open: open[start]!.at, close: at };
    open.length = start;
    if (pair.open[0] <= offset && offset < pair.close[1] && (!best || pair.open[0] > best.open[0])) best = pair;
  }
  return best;
}

/** Where Vim looks from: in the indent of a line, from its first letter. */
export function tagOffset(line: string, ch: number): number {
  const first = line.search(/\S/);
  return first > ch ? first : ch;
}
