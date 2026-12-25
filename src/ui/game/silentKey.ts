import { textEquals } from '../../core/goals';
import { ledAway, notFound, onOtherLines, startersOf, type Needs } from '../../core/keyAdvice';
import type { Key, Level, Pos } from '../../core/types';
import type { Engine, EngineMode } from '../../editor/engine';
import { pageStrings } from '../../i18n/pages';

const t = pageStrings.game;
const ta = pageStrings.advice;

/** Keys that Vim took and that did nothing, or not what the player meant: what to say about them. */

/** `:` commands that are typed to change text: :s, :%s, :g and :v. */
const CHANGES_LINES = /^[%'<>,\d.$]*(s|g!?|v)\//;

/** Commands that can take a wrong letter out again. The first level has none of them. */
const REPAIRS = /^(u|x|X|s|S|r|dd?|cc?|C|D|~|:.*)$/;
/** What to say when Vim took a key and nothing happened: it only beeps, which a page cannot show. */
function silentKey(key: Key, waiting: string, mode: EngineMode, search: string | null, lines: readonly string[], at: Pos, engine: Engine, needs: Needs | null, allowed: readonly string[]): string | null {
  if (engine.mode() !== 'normal' && mode === 'normal') return null;
  const now = engine.cursor();
  if (!textEquals(engine.lines(), lines) || now.line !== at.line || now.ch !== at.ch) return null;
  if (mode === 'prompt') {
    // Only plain text: a pattern can match without standing in the text as it is typed.
    return key === '<CR>' && search && /^[\w ]+$/.test(search) && !lines.some((l) => l.toLowerCase().includes(search.toLowerCase())) ? ta.searchNotFound(search) : null;
  }
  if (mode === 'insert' || mode === 'confirm') return null;
  if (!waiting && mode === 'normal' && key === 'u') return ta.nothingToUndo(allowed.includes('<C-r>') && engine.canRedo());
  if (!waiting && key === '<C-r>') return ta.nothingToRedo;
  if (needs) return ta.needsFirst(needs, startersOf(needs, allowed));
  const find = /[fFtT]$/.exec(waiting)?.[0];
  const missing = find && key !== '<Esc>' && notFound(find, key, lines[at.line]!, at.ch);
  return missing ? ta.notFound(missing) : null;
}

/** What to remember before Vim gets a key, to tell afterwards whether it did something. */
export interface KeySent {
  key: Key;
  /** The start of the command this key goes on with. */
  waiting: string;
  mode: EngineMode;
  prompt: { kind: string; text: string } | undefined;
  lines: readonly string[];
  at: Pos;
  /** What the command needs first and does not have. */
  needs: Needs | null;
}

export const beforeKey = (engine: Engine, key: Key, waiting: string, mode: EngineMode, prompt: KeySent['prompt']): KeySent => ({
  key,
  waiting,
  mode,
  prompt,
  lines: engine.lines(),
  at: engine.cursor(),
  needs: mode === 'prompt' ? null : engine.missing(waiting + key),
});

/**
 * The message for a key that did nothing (the last one that fits), and whether it still lacks something first.
 * `typedFrom`: the text before the typing that this key may end.
 */
export function afterKey(sent: KeySent, engine: Engine, level: Level, finished: boolean, typedFrom: readonly string[]): { message: string | null; lacks: boolean } {
  const { key, waiting, mode, prompt, lines, at, needs } = sent;
  const nothing = finished ? null : silentKey(key, waiting, mode, prompt?.kind === '/' ? prompt.text : null, lines, at, engine, needs, level.allowed);
  let message = nothing;
  if (mode === 'insert' && key === '<Esc>' && level.kind === 'edit' && !level.practice && !textEquals(engine.lines(), level.target)) {
    if (!level.allowed.some((a) => REPAIRS.test(a))) message = ta.cannotDelete;
    // Later on a player knows u, and a step away can be part of a plan.
    else if (level.chapter === 0 && ledAway(typedFrom, engine.lines(), level.target)) message = ta.ledAway(level.allowed.includes('u'));
  }
  if (key === '<CR>' && prompt?.kind === ':' && CHANGES_LINES.test(prompt.text) && engine.mode() === 'normal' && textEquals(engine.lines(), lines)) {
    const word = onOtherLines(prompt.text, lines, at.line);
    message = word ? t.otherLines(word, level.allowed.includes(':%s')) : t.nothingChanged;
  }
  return { message, lacks: !!nothing && !!needs };
}
