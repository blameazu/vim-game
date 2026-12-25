import { BY_NUMBER, BY_NUMBER_ASKING, exName } from '../../core/commands';
import { isJump, lineCommand } from '../../core/lineCommand';
import { jsExCommand, jsPattern, typedReplacement } from '../../core/vimPattern';
import { byNumber, landAfterEach } from './lineCommands';
import { jumping, jumpsOf, searchedInPlace } from './jumpList';
import { registerText } from './macros';
import { upToMatch } from './motions';
import { Pos, V, live, proto } from './shared';

/* eslint-disable @typescript-eslint/no-explicit-any */

/** How the line starts in which `:s` with the c flag asks about a match. */
export const ASK_LABEL = 'replace with ';

/** Puts the cursor where Vim leaves it after a `:` command that changed the text. */
let settleEx: (cm: any, name: string, from: number, text: string, before: string) => void = () => {};

const verbOf = (text: string) => lineCommand(text)?.verb ?? lineCommand(`%${text.trim()}`)?.verb;

/** After :s and :d, `u` puts the cursor at the start of the first line they changed, and not where `:` was pressed. */
function undoToChange<T>(text: string, run: () => T): T {
  const verb = verbOf(text);
  const { exChange } = live;
  live.exChange = verb === 's' || verb === 'd' ? verb : null;
  try {
    return run();
  } finally {
    live.exChange = exChange;
  }
}

/** `@:` runs the last `:` command again. codemirror-vim does that without the prompt, so the cursor is put right here. */
export function repeatEx(cm: any, repeat: () => boolean): boolean {
  const { line } = cm.getCursor();
  const before: string = cm.getValue();
  const last: string | undefined = V.getVimGlobalState_().lastEx;
  const handled = undoToChange(last ?? '', repeat);
  if (last && cm.getValue() !== before) settleEx(cm, exName(last), line, last, before);
  return handled;
}

/** The : and / lines. */
export function patchPrompts(): void {
  // While you type a search, codemirror-vim already keeps the half-typed text as the last search.
  // In Vim a prompt that is given up (Esc, or Backspace when it is empty) changes nothing for `n`,
  // and an empty or broken pattern leaves the last one in place.
  // Patterns are read the way Vim reads them (src/core/vimPattern.ts).
  const asking = (cm: any): boolean => !!cm.state.dialog?.textContent.startsWith(ASK_LABEL);
  /** Does the running :s replace every match of a line (the g flag)? */
  let eachMatch = false;
  /** `:` on a selection ends it, with the cursor where the selection starts. */
  const endSelection = (cm: any) => {
    const { vim } = cm.state;
    const { anchor, head } = vim.sel;
    const down = anchor.line < head.line || (anchor.line === head.line && anchor.ch <= head.ch);
    const to = down ? new Pos(anchor.line, vim.visualLine ? 0 : anchor.ch) : new Pos(head.line, head.ch);
    // As Vim's own operation, or the moved cursor would count as a mouse selection and gv would forget the lines.
    cm.operation(() => {
      cm.curOp.isVimOp = true;
      V.exitVisualMode(cm);
      cm.setCursor(to);
    });
  };
  /** Vim ends :s, :sort, :d and :g on the first letter of a line: the last one changed, or the first one sorted. */
  settleEx = (cm: any, name: string, from: number, text: string, before: string) => {
    // These end where they should already.
    if (name === BY_NUMBER || name === BY_NUMBER_ASKING) return;
    if (name === ':g' || name === ':v') return landAfterEach(cm, text, before.split('\n'));
    const sorted = name.endsWith('sort');
    if (!sorted && !/(^:%?|>)(s|d)$/.test(name)) return;
    const line = sorted ? (name.includes('<') ? from : 0) : cm.getCursor().line;
    cm.setCursor(line, Math.max(0, (cm.getLine(line) as string).search(/\S/)));
  };
  // "Found 11 matches" in red covered a line after every :s. A missing word is said the way Vim says it:
  // codemirror-vim shows its regular expression and an option the game does not have.
  const notify = proto.openNotification;
  proto.openNotification = function (this: any, message: HTMLElement, options: unknown) {
    const text = message.textContent ?? '';
    if (text.startsWith('Found ')) return () => {};
    const missing = /^No match(?:es|) (?:for|found) \/(.*)\/[a-z]*(?: \(set nopcre.*\))?$/.exec(text);
    if (missing) message.textContent = `E486: Pattern not found: ${missing[1]}`;
    return notify.call(this, message, options);
  };
  const dialog = proto.openDialog;
  const openDialog = function (this: any, template: HTMLElement, callback: any, options: any) {
    // Clicking elsewhere used to close the prompt without a key, so the keys no longer told the whole story.
    // What may be typed into it is decided in VimEditor.tsx.
    return dialog.call(this, template, callback, { ...options, closeOnBlur: false });
  };
  proto.openDialog = function (this: any, template: HTMLElement, callback: any, options: any) {
    const label = template.textContent ?? '';
    if (label.startsWith(':')) {
      const macro = V.getVimGlobalState_().macroModeState;
      const run = (text: string) => {
        const selected = this.state.vim.visualMode ? this.state.vim.sel : null;
        if (selected) endSelection(this);
        // With Vim's own state, so that a new level starts without it and a hidden editor gives it back.
        V.getVimGlobalState_().lastEx = text;
        eachMatch = /\/[a-z]*g[a-z]*\s*$/.test(text);
        const { line } = this.getCursor();
        // One selected line is sorted already. codemirror-vim took the first line on its own for the whole file.
        if (selected && selected.anchor.line === selected.head.line && /sort\b/.test(text)) return;
        const before = this.getValue();
        const { vim } = this.state;
        const { lastSelection } = vim;
        const verb = verbOf(text);
        const command = () => {
          try {
            undoToChange(text, () => callback?.(byNumber(text) ?? jsExCommand(text)));
          } catch {
            // Already shown under the editor: a broken pattern, or :s// with no pattern before it.
          }
          return asking(this) || this.getValue() !== before;
        };
        if (verb && isJump(verb)) jumping(this, command);
        else command();
        // The command ends Visual mode once more, and gv then forgot what was selected.
        vim.lastSelection = lastSelection;
        const name = exName(text);
        // :norm that typed at the end of a line left the cursor behind it.
        const at = this.getCursor();
        const end = Math.max(0, this.getLine(at.line).length - 1);
        if (!asking(this) && at.ch > end) this.setCursor(new Pos(at.line, end));
        if (!asking(this) && (this.getValue() !== before || name.endsWith('sort'))) settleEx(this, name, line, text, before);
      };
      if (macro.isPlaying) {
        live.macroEx = { text: '', run };
        return () => {};
      }
      // Esc ends the selection too, as in Vim.
      const giveUp = (e: KeyboardEvent, value: string) => {
        if ((e.key === 'Escape' || (e.key === 'Backspace' && value === '')) && this.state.vim.visualMode) endSelection(this);
      };
      const typed = (e: KeyboardEvent, value: string, close: unknown) => {
        const handled = options.onKeyDown?.(e, value, close);
        giveUp(e, value);
        return handled;
      };
      if (!macro.isRecording) return openDialog.call(this, template, run, { ...options, onKeyDown: typed });
      // codemirror-vim records only the `:`, so playing the macro stopped at an empty prompt.
      // Record what was typed too, as Vim does.
      const onKeyDown = (e: KeyboardEvent, value: string, close: unknown) => {
        const handled = typed(e, value, close);
        if (e.key === 'Escape' || (e.key === 'Backspace' && value === '')) registerText(macro, '<Esc>');
        else if (e.key === 'Enter') registerText(macro, value + '<CR>');
        return handled;
      };
      return openDialog.call(this, template, run, { ...options, onKeyDown });
    }
    if (label.startsWith(ASK_LABEL)) {
      // Show the new text as it was typed, not as codemirror-vim writes it.
      const shown = template.querySelector('strong');
      if (shown) shown.textContent = typedReplacement(shown.textContent ?? '');
      // The answer changes the text, so it counts as a key that Vim handles.
      const onKeyDown = (e: KeyboardEvent, value: string, close: unknown) => {
        live.handling++;
        try {
          const { line } = this.getCursor();
          options.onKeyDown(e, value, close);
          // Without the g flag only the first match of a line counts. codemirror-vim went on to the next one after n.
          while (e.key === 'n' && !eachMatch && asking(this) && this.getCursor().line === line) options.onKeyDown(e, value, close);
          // After the last replacement the cursor goes to the start of its line. After n, q or Esc it stays on the match.
          if (!asking(this) && e.key === 'a') settleEx(this, ':s', line, '', '');
          if (!asking(this) && (e.key === 'y' || e.key === 'l')) this.setCursor(this.getCursor().line, 0);
          return true;
        } finally {
          live.handling--;
        }
      };
      return openDialog.call(this, template, callback, { ...options, onKeyDown });
    }
    if (!/^[/?]/.test(label)) return openDialog.call(this, template, callback, options);
    // The label "(JavaScript regexp: set pcre)" switches the pattern language when clicked.
    template.children[1]?.remove();
    const search = V.getVimGlobalState_();
    const before = search.query;
    const reversed = live.wasReversed;
    const onKeyDown = (e: KeyboardEvent, value: string, close: unknown) => {
      const handled = options.onKeyDown?.(e, value, close);
      const givenUp = e.key === 'Escape' || (e.key === 'Backspace' && value === '');
      if (givenUp) search.isReversed = reversed;
      if (givenUp || e.key === 'Enter') search.query = before;
      return handled;
    };
    const onKeyUp = (e: KeyboardEvent, value: string, close: unknown) => options.onKeyUp?.(e, jsPattern(value), close);
    const from = this.getCursor();
    const runSearch = (text: string) => {
      const jumps = jumpsOf(this);
      // d/word and c/word change the text here, so it counts as a key that Vim handles.
      live.handling++;
      try {
        // As Vim's own operation, or the text d?word takes would count as a mouse selection.
        const search = () =>
          this.operation(() => {
            this.curOp.isVimOp = true;
            callback?.(jsPattern(text));
          });
        const operator = this.state.vim?.inputState.operator;
        if (operator) upToMatch(this, operator, search);
        else search();
      } finally {
        live.handling--;
      }
      searchedInPlace(this, from, jumps);
    };
    return openDialog.call(this, template, runSearch, { ...options, onKeyDown, onKeyUp });
  };
}
