import { PixelArt, type Palette } from './Pixel';

/**
 * One 9x9 emblem per chapter, drawn by hand like the monk (docs/art.md).
 * Colors come from the theme, so the emblems follow it.
 */
export const EMBLEM_PALETTE: Palette = {
  a: 'var(--accent)',
  w: 'var(--warn)',
  t: 'var(--text)',
  d: 'var(--text-dim)',
  b: 'var(--border)',
  r: 'var(--danger)',
};

// prettier-ignore
export const EMBLEMS: Record<number, readonly string[]> = {
  // Survival: the way out (:q).
  0: ['.ddddddd.', '.dbbbbbd.', '.dbbbbbd.', '.dbbbbbd.', '.dbbbbad.', '.dbbbbbd.', '.dbbbbbd.', '.dbbbbbd.', 'ddddddddd'],
  // Basic moves: h j k l, four ways.
  1: ['....a....', '...aaa...', '....a....', '.a..a..a.', 'aaaaaaaaa', '.a..a..a.', '....a....', '...aaa...', '....a....'],
  // Words and lines: hop from one word to the next.
  2: ['..aaaa...', '.a....a..', '.a....a..', '.a...aaa.', '......a..', '.........', 'tt.tt.ttt', 'tt.tt.ttt', '.........'],
  // Precise jumps: f and t hit the mark.
  3: ['....w....', '..wwwww..', '.w..w..w.', '.w.....w.', 'www.a.www', '.w.....w.', '.w..w..w.', '..wwwww..', '....w....'],
  // Big jumps: gg and G, top to bottom.
  4: ['ttttttttt', '....a....', '...aaa...', '..a.a.a..', '....a....', '..a.a.a..', '...aaa...', '....a....', 'ttttttttt'],
  // Basic editing: a pencil.
  5: ['......ww.', '.....wwww', '....awww.', '...aaaw..', '..aaaa...', '.aaaa....', '.taa.....', 'tt.......', '.........'],
  // Verb + motion: scissors.
  6: ['t.......t', '.t.....t.', '..t...t..', '...t.t...', '....t....', '.aa...aa.', 'a..a.a..a', 'a..a.a..a', '.aa...aa.'],
  // Text objects: a word inside brackets.
  7: ['.a.....a.', 'a.......a', 'a.......a', 'a.ttttt.a', 'a.ttttt.a', 'a.......a', 'a.......a', '.a.....a.', '.........'],
  // Repeat: the dot, going around again.
  8: ['..aaaa.a.', '.a....aa.', 'a....aaa.', 'a........', 'a...w...a', 'a.......a', '.a.....a.', '..aaaaa..', '.........'],
  // WORDs: a big W.
  9: ['.........', 'a.......a', 'a.......a', 'a...a...a', 'a...a...a', 'a..a.a..a', 'a.a...a.a', '.a.....a.', '.........'],
  // Line shortcuts: to either end of the line.
  10: ['.........', '.........', 'a.......a', 'a.a...a.a', 'aaaaaaaaa', 'a.a...a.a', 'a.......a', '.........', '.........'],
  // Replace: swap one thing for another.
  11: ['.........', '......a..', 'aaaaaaaa.', '......a..', '.........', '..w......', '.wwwwwwww', '..w......', '.........'],
  // Macros: the record light (q).
  12: ['..ddddd..', '.d.....d.', 'd..rrr..d', 'd.rrrrr.d', 'd.rrrrr.d', 'd.rrrrr.d', 'd..rrr..d', '.d.....d.', '..ddddd..'],
  // Visual mode: an eye.
  13: ['.........', '..ttttt..', '.t.....t.', 't..aaa..t', 't.aawaa.t', 't..aaa..t', '.t.....t.', '..ttttt..', '.........'],
  // Search the word under the cursor: *.
  14: ['....w....', '.w..w..w.', '..w.w.w..', '...www...', 'wwwwwwwww', '...www...', '..w.w.w..', '.w..w..w.', '....w....'],
  // Indent and case: > pushes lines in.
  15: ['.........', 'tttttttt.', '.........', 'a..ttttt.', '.a.......', '..a.tttt.', '.a.......', 'a..ttttt.', '.........'],
  // Marks and registers: a bookmark.
  16: ['.wwwwwww.', '.wwwwwww.', '.wwwwwww.', '.wwwwwww.', '.wwwwwww.', '.www.www.', '.ww...ww.', '.w.....w.', '.........'],
  // Small fixes: a hammer.
  17: ['.tttttt..', '.ttttttt.', '.tttttt..', '...ww....', '...ww....', '...ww....', '...ww....', '...ww....', '...ww....'],
  // Search and change: a magnifier.
  18: ['.ttttt...', 't.....t..', 't..a..t..', 't.aaa.t..', 't..a..t..', '.ttttt...', '.....ww..', '......ww.', '.......ww'],
  // More text objects: quotes.
  19: ['.........', '.........', '.aa..aa..', '.aa..aa..', '..a...a..', '.a...a...', '.........', '.........', '.........'],
  // Ex commands: a prompt with a colon.
  20: ['ddddddddd', 'dbbbbbbbd', 'd.......d', 'd.a.....d', 'd.......d', 'd.a.aaa.d', 'd.......d', 'd.......d', 'ddddddddd'],
  // Finer moves: a ruler with one column marked.
  21: ['.........', '.....w...', '.....w...', 'ttttttttt', 't.t.twt.t', 't.t.t.t.t', 't...t...t', 'ttttttttt', '.........'],
  // Small tools: a wrench.
  22: ['.tt...tt.', '.tt...tt.', '.ttttttt.', '..ttttt..', '....w....', '....w....', '....w....', '....w....', '...www...'],
  // Do it again: a circular arrow.
  23: ['.........', '..aaaa.a.', '.a....aa.', 'a....aaa.', 'a........', 'a.......a', '.a.....a.', '..aaaaa..', '.........'],
  // Ctrl commands: a key cap.
  24: ['.........', '.ttttttt.', 'td.....dt', 't..aaa..t', 't.a.....t', 't..aaa..t', 'td.....dt', 'ttttttttt', '.ddddddd.'],
  // There and back: an arrow out and an arrow home.
  25: ['......a..', 'aaaaaaaa.', 'aaaaaaaaa', 'aaaaaaaa.', '......a..', '..t......', '.tttttttt', 'ttttttttt', '.tttttttt'],
  // HTML tags: < / >.
  26: ['.........', '.........', '..t...t..', '.t..a..t.', 't..a....t', '.t.a...t.', '..t...t..', '.........', '.........'],
  // A clipboard with a text cursor.
  27: ['..ttttt..', '.ttaaatt.', '.t.....t.', '.t.aaa.t.', '.t..a..t.', '.t..a..t.', '.t.aaa.t.', '.t.....t.', '.ttttttt.'],
  // A question mark: Vim asks first.
  28: ['..ttttt..', '.tt...tt.', '......tt.', '.....tt..', '....tt...', '....t....', '.........', '....a....', '.........'],
  // Straight code: steps of an indent.
  29: ['ttttt....', '.........', '..aaaaa..', '.........', '....ttttt', '.........', '..aaaaa..', '.........', 'ttttt....'],
  // In and out of Vim: a page with an arrow through it.
  30: ['..ttttttt', '..t.....t', '..t..a..t', '.....aa.t', 'aaaaaaaat', '.....aa.t', '..t..a..t', '..t.....t', '..ttttttt'],
  // Select, then again: a selection and its copy.
  31: ['aaaaaa...', 'a....a...', 'a..tttttt', 'a..t.a..t', 'a..t.a..t', 'aaaaaa..t', '...t....t', '...t....t', '...tttttt'],
};

export const EMBLEM_SIZE = 9;

/** The chapter's emblem, as decoration next to its name. Nothing for chapters without one. */
export function Emblem({ chapter, scale = 2 }: { chapter: number; scale?: number }) {
  const rows = EMBLEMS[chapter];
  if (!rows) return null;
  return <PixelArt rows={rows} palette={EMBLEM_PALETTE} scale={scale} className="emblem" testId={`emblem-${chapter}`} />;
}
