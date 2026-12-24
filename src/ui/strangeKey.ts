import { isTouchOnly, needsKeyboard } from '../core/device';
import { adviseForeign, movesCaret, type AdviceContext } from '../core/keyAdvice';
import { IS_MAC, type classifyKeyEvent } from '../core/keys';
import { pageStrings } from '../i18n/pages';

const t = pageStrings.game;

/** A key kept away from Vim: what to say about it (null: nothing), and whether the browser may still have it. */
export interface Block {
  message: string | null;
  preventDefault: boolean;
}

interface StrangeOptions {
  /** A Ctrl command is open here. */
  usesCtrl: boolean;
  /** Arrows in Normal mode only get the plain message. */
  plainArrows: boolean;
}

/** An input method or a keyboard on the screen: the game cannot see which key was pressed. */
export const unseenKey = () => (needsKeyboard() ? t.screenKeys : isTouchOnly() ? t.imeTouch : t.ime);

/** What to use instead of the mouse. While typing, h j k l would only type letters. */
export const mouseKeys = (level: AdviceContext['level'], mode: AdviceContext['mode']): string[] => (mode === 'normal' ? ['h', 'j', 'k', 'l'].filter((key) => level.allowed.includes(key)) : []);

/**
 * Keys that never reach Vim, in levels and in endless practice alike: input methods, arrows, browser shortcuts,
 * Tab, F1 to F12, and Ctrl where no Ctrl command is open. Null: a key for Vim, or one the screen itself uses.
 */
export function strangeKey(e: KeyboardEvent, c: ReturnType<typeof classifyKeyEvent>, ctx: AdviceContext, { usesCtrl, plainArrows }: StrangeOptions): Block | null {
  const block = (message: string | null, preventDefault = true): Block => ({ message, preventDefault });
  const foreign = () => {
    const advice = adviseForeign(e, c, ctx);
    return advice && pageStrings.advice.key(advice);
  };
  switch (c.kind) {
    case 'ime':
      return block(unseenKey());
    case 'arrow':
      if (plainArrows && ctx.mode === 'normal') return block(t.noMoving);
      return block(foreign() ?? t.noMoving);
    case 'other':
      // The way out of the editor without a mouse: the browser moves the focus.
      if (c.name === 'Tab') return e.shiftKey ? block(null, false) : block(t.tabKey);
      if (/^F\d+$/.test(c.name)) return block(null, false);
      return block(c.name === 'Dead' ? t.deadKey : (foreign() ?? t.blockedOther(c.name)));
    case 'ctrl':
    case 'modified':
      // Where no Ctrl command is open, the browser keeps its shortcuts (Ctrl-R reloads).
      if (c.kind === 'ctrl' && usesCtrl) return null;
      // Leave browser shortcuts alone, except those that move the cursor; just keep them away from Vim.
      return block(foreign() ?? t.modified, movesCaret(e, IS_MAC));
    default:
      return null;
  }
}
