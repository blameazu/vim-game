import { exName } from '../../core/commands';
import { INSERT_KEYS, adviseLeaving, adviseRefused, type AdviceContext, type RefusedKey } from '../../core/keyAdvice';
import type { Level } from '../../core/types';
import { pageStrings } from '../../i18n/pages';

const t = pageStrings.game;
const ta = pageStrings.advice;

/** Why a level does not take this key, and what to press instead. `idle`: Vim was not waiting for the rest of a command. */
export function refusedKey(pressed: RefusedKey, ctx: AdviceContext, level: Level, idle: boolean, allowedText: readonly string[]): string {
  const { key, result: r, waiting, caps } = pressed;
  const { mode } = ctx;
  const advice = r.reason === 'exNotAllowed' ? adviseLeaving(r.command.slice(1), ctx, true) : adviseRefused(pressed, ctx);
  // "Press i first" does not help someone who did, with Caps Lock on.
  if (!advice && caps && mode === 'normal' && idle && /^[A-Z]$/.test(key)) return ta.capsOn;
  // The most common first mistake: typing text in Normal mode. Say how to start typing.
  const insert = INSERT_KEYS.find((k) => level.allowed.includes(k));
  if (!advice && level.kind === 'edit' && mode === 'normal' && idle && insert && /^[A-Za-z0-9]$/.test(key) && (r.reason === 'notAllowed' || r.reason === 'unknown'))
    return t.typeInNormal(key, insert);
  if (key === '<BS>' && mode === 'normal' && level.kind === 'edit' && idle) {
    if (level.allowed.includes('x')) return t.backspaceX;
    if (insert) return t.backspaceInsert(insert);
  }
  // i on a selection waits for a text object. Where none is taught, the player wants to type.
  if ((mode === 'visual' || mode === 'visual line') && (waiting === 'i' || waiting === 'a') && !level.allowed.some((a) => a.length === 2 && a[0] === waiting)) return t.selectionTypes(waiting);
  // A small i in a block waits for a text object like iw, so the text that follows is refused.
  if (mode === 'visual block' && waiting === 'i' && level.allowed.includes('I')) return t.blockInsert;
  if (r.reason === 'notAllowed' && r.command === ':' && mode === 'normal' && level.allowed.some((a) => a.startsWith(":'<,'>"))) return t.selectFirst;
  if (advice) return ta.key(advice);
  if (r.reason === 'exNotAllowed' && level.allowed.includes(exName(`'<,'>${r.command.slice(1)}`))) return t.selectFirst;
  if (r.reason === 'exNotAllowed' && r.command.startsWith(":'<,'>%")) return t.noPercent;
  if (r.reason === 'notAllowed' && waiting) {
    // `>j` where only `>>` is taught, `@j`, `vit`: Vim took the first key and still waits, so name what may follow.
    const first = waiting.at(-1)!;
    const follow = level.allowed.filter((a) => a.length === 2 && a[0] === first);
    if (r.command[0] === first && follow.length > 0) return t.cannotGoOn(r.command === first ? first + key : r.command, follow);
  }
  if (r.reason === 'notAllowed') return t.blocked(r.command, allowedText);
  if (r.reason === 'exNotAllowed') return t.exBlocked(r.command, level.allowed.filter((a) => a.startsWith(':')));
  if (r.reason === 'insertKey') return t.insertKey;
  if (r.reason === 'confirmKey') return t.confirmKey;
  return t.unknown(key);
}
