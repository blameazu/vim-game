/**
 * Levels whose commands have a second text for reviews (src/levels/fresh.ts, which loads only when one is
 * played), because no other short level asks for them without naming them.
 */
const TEACHING = new Set(
  (
    'move-caret till-t append-a open-o obj-word obj-paren line-D-C line-J line-tilde sub-all inner-brackets shift-lines shift-motion ' +
    'case-word case-line mark-delete register-zero global-delete quick-cc search-back obj-around obj-ap obj-angle ex-norm ex-sort tool-x-s ' +
    'tool-g-tilde ctrl-number again-at-colon jump-forward insert-wrap replace-ask select-sort indent-line clip-typing select-again ' +
    'edit-redo obj-brackets obj-tick jump-typing jump-changes insert-restart move-column tool-y'
  ).split(' '),
);

const MARK = '~2';
export const hasFresh = (teaching: string): boolean => TEACHING.has(teaching);
export const freshId = (teaching: string): string => teaching + MARK;
/** The level that teaches what a second text asks for, or null for any other level. */
export const freshOf = (id: string): string | null => (id.endsWith(MARK) && hasFresh(id.slice(0, -MARK.length)) ? id.slice(0, -MARK.length) : null);
