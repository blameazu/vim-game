import { describe, expect, it } from 'vitest';
import { LEVELS } from '.';
import { ZH_LEVELS } from '../i18n/zh-TW-levels';
import { splitCommands } from '../core/commands';
import { parseKeys } from '../core/keys';
import { missingUse, situations, USES } from './uses';

const LANGUAGES = [0, 1] as const;
const taught = LEVELS.filter((l) => l.newCommands.length > 0);
const words = (en: string, language: 0 | 1) => (language === 0 ? en : ZH_LEVELS[en]!);

/** Texts that once failed players or were made bad on purpose: none says when to use the command. */
const BAD: Record<string, [en: string[], zh: string[]]> = {
  // blame, 2026-12-24: what is gn good for?
  'cgn-dot': [
    ['`gn` is the next search match, as a text object. `cgn` changes it, `dgn` deletes it.', 'Then `.` finds the next match and changes it too: no `n` needed.'],
    ['`gn` 是一個文字物件，代表下一個搜尋結果。`cgn` 修改它，`dgn` 刪掉它。', '接著按 `.`，就會找到下一個並做同樣的修改，不用按 `n`。'],
  ],
  star: [
    ['`*` searches for the word under the cursor and jumps to the next place it is used.', 'It matches whole words only: on "total" it skips "totals". Then `n` keeps going.'],
    ['`*` 搜尋游標下的字，跳到下一個用到它的地方。', '它只找完整的字：在「total」上按，會跳過「totals」。接著用 `n` 繼續找。'],
  ],
  'obj-ap': [
    ['`ap` is a paragraph and the empty line after it. `dap` cuts a whole block; `p` puts it back somewhere else.'],
    ['`ap` 是一段加上後面的空行。`dap` 剪下整段，`p` 把它貼到別的地方。'],
  ],
  'select-again': [
    ['After a command the selection is gone, but Vim remembers it. `gv` selects the same text again.'],
    ['指令做完，選取就不見了，但 Vim 還記得。`gv` 會重新選取同一個範圍。'],
  ],
  'dot-repeat': [['`.` (dot) does it again.', 'This is useful in many cases.'], ['`.`（點）會再做一次。', '這在很多情況下都很有用。']],
};

describe('every teaching level says when its command is useful', () => {
  it('has the words marked, and only for levels that teach something', () => {
    expect(Object.keys(USES).sort()).toEqual(taught.map((l) => l.id).sort());
  });

  it('still has those words, in both languages', () => {
    const missing = taught.flatMap((l) =>
      LANGUAGES.flatMap((n) =>
        missingUse(l.id, l.intro.map((t) => words(t.en, n)), words(l.recommended.reason.en, n), USES[l.id], n).map((m) => `${l.id} ${['en', 'zh'][n]}: ${m}`),
      ),
    );
    expect(missing).toEqual([]);
  });

  it('compares with commands the player has met', () => {
    const early: string[] = [];
    const met = new Set<string>();
    for (const l of taught) {
      for (const [, span] of USES[l.id]!.instead?.[0].matchAll(/`([^`]+)`/g) ?? [])
        if (!span!.startsWith(':')) early.push(...splitCommands(parseKeys(span!)).flatMap((c) => c.parts).filter((c) => !met.has(c)).map((c) => `${l.id}: ${c}`));
      for (const c of l.newCommands) for (const k of c.keys.split(' ')) met.add(k);
    }
    expect(early).toEqual([]);
  });

  it('turns away the texts that did not say it', () => {
    for (const [id, text] of Object.entries(BAD))
      for (const n of LANGUAGES) {
        expect(situations(text[n], n), id).toEqual([]);
        expect(missingUse(id, text[n], '', USES[id], n), id).not.toEqual([]);
        // Nor does it help to mark what the command does.
        expect(missingUse(id, text[n], '', { when: [text[0][0]!, text[1][0]!], instead: USES[id]!.instead! }, n), id).not.toEqual([]);
      }
  });
});
