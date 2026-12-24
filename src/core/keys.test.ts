import { describe, expect, it } from 'vitest';
import { classifyInLevel, classifyKeyEvent, parseKeys } from './keys';
import { CommandGate, exName, missedCommands, parseNormal, splitCommands } from './commands';

describe('parseKeys', () => {
  it('splits single keys and named keys', () => {
    expect(parseKeys('jw$<Esc>0')).toEqual(['j', 'w', '$', '<Esc>', '0']);
    expect(parseKeys('a<b')).toEqual(['a', '<', 'b']);
  });
});

describe('classifyKeyEvent', () => {
  it('detects IME input in all three ways', () => {
    expect(classifyKeyEvent({ key: 'j', isComposing: true }).kind).toBe('ime');
    expect(classifyKeyEvent({ key: 'Process' }).kind).toBe('ime');
    expect(classifyKeyEvent({ key: 'j', keyCode: 229 }).kind).toBe('ime');
  });

  it('with an input method or another alphabet on, the physical key counts', () => {
    const key = (e: Partial<Parameters<typeof classifyKeyEvent>[0]>) => classifyKeyEvent({ key: 'Process', keyCode: 229, ...e });
    expect(key({ code: 'KeyJ' })).toEqual({ kind: 'key', key: 'j', byCode: true });
    expect(key({ code: 'KeyG', shiftKey: true })).toEqual({ kind: 'key', key: 'G', byCode: true });
    expect(key({ code: 'Digit4', shiftKey: true })).toEqual({ kind: 'key', key: '$', byCode: true });
    expect(key({ code: 'Semicolon', shiftKey: true })).toEqual({ kind: 'key', key: ':', byCode: true });
    expect(key({ code: 'Backslash', shiftKey: true })).toEqual({ kind: 'key', key: '|', byCode: true });
    expect(key({ code: 'Space' })).toEqual({ kind: 'key', key: '<Space>', byCode: true });
    expect(key({ code: 'Escape' })).toEqual({ kind: 'key', key: '<Esc>', byCode: true });
    expect(key({ code: 'KeyR', ctrlKey: true })).toEqual({ kind: 'ctrl', key: '<C-r>', byCode: true });
    // Safari tells nothing about the key.
    expect(key({ code: 'Unidentified' }).kind).toBe('ime');
    expect(key({ key: 'Shift', code: 'ShiftLeft' }).kind).toBe('ignore');
    for (const [k, code, want] of [['ㄨ', 'KeyJ', 'j'], ['о', 'KeyJ', 'j'], ['ξ', 'KeyJ', 'j'], ['：', 'Semicolon', ':'], ['ˇ', 'Digit3', '3'], ['，', 'Comma', ',']] as const)
      expect(classifyKeyEvent({ key: k, code, shiftKey: want === ':' }), k).toEqual({ kind: 'key', key: want, byCode: true });
    // Keyboards with Latin letters keep their own keys.
    for (const [k, code] of [['ö', 'Semicolon'], ['é', 'Digit2'], ['z', 'KeyY'], ['§', 'Backquote']] as const) expect(classifyKeyEvent({ key: k, code })).toEqual({ kind: 'key', key: k });
  });
  it('maps Esc and Enter to Vim names', () => {
    expect(classifyKeyEvent({ key: 'Escape' })).toEqual({ kind: 'key', key: '<Esc>' });
    expect(classifyKeyEvent({ key: 'Enter' })).toEqual({ kind: 'key', key: '<CR>' });
  });
  it('ignores lone modifiers and blocks combos and arrows', () => {
    expect(classifyKeyEvent({ key: 'Shift' }).kind).toBe('ignore');
    expect(classifyKeyEvent({ key: 'w', ctrlKey: true }).kind).toBe('modified');
    expect(classifyKeyEvent({ key: 'ArrowLeft' }).kind).toBe('arrow');
    expect(classifyKeyEvent({ key: 'F2' }).kind).toBe('restart');
    expect(classifyKeyEvent({ key: 'F4' }).kind).toBe('hint');
    expect(classifyKeyEvent({ key: 'Backspace' })).toEqual({ kind: 'key', key: '<BS>' });
  });
  it('takes symbols typed with Option on a Mac, but not Option with a letter', () => {
    expect(classifyKeyEvent({ key: '{', altKey: true }, true)).toEqual({ kind: 'key', key: '{' });
    expect(classifyKeyEvent({ key: '@', altKey: true }, true)).toEqual({ kind: 'key', key: '@' });
    expect(classifyKeyEvent({ key: 'ƒ', altKey: true }, true).kind).toBe('modified');
    expect(classifyKeyEvent({ key: '[', altKey: true, metaKey: true }, true).kind).toBe('modified');
    expect(classifyKeyEvent({ key: '[', altKey: true }, false).kind).toBe('modified');
  });
  it('names the Ctrl commands the game teaches, and leaves other combos alone', () => {
    expect(classifyKeyEvent({ key: 'r', ctrlKey: true })).toEqual({ kind: 'ctrl', key: '<C-r>' });
    // Caps Lock on: still the same key. With Shift held it is another browser shortcut.
    expect(classifyKeyEvent({ key: 'R', ctrlKey: true })).toEqual({ kind: 'ctrl', key: '<C-r>' });
    expect(classifyKeyEvent({ key: 'R', ctrlKey: true, shiftKey: true }).kind).toBe('modified');
    expect(classifyKeyEvent({ key: 'v', ctrlKey: true, altKey: true }).kind).toBe('modified');
    expect(classifyKeyEvent({ key: 'v', metaKey: true }).kind).toBe('modified');
    for (const key of ['w', 'n', 't', 'c']) expect(classifyKeyEvent({ key, ctrlKey: true }).kind).toBe('modified');
  });
  it('keeps shifted characters', () => {
    expect(classifyKeyEvent({ key: '$' })).toEqual({ kind: 'key', key: '$' });
  });
});

describe('classifyInLevel', () => {
  const jumps = ['j', '<C-o>', '<C-i>'];
  it('reads Tab as Ctrl-i where the level has it, in Normal mode only', () => {
    expect(classifyInLevel({ key: 'Tab' }, jumps, 'normal')).toEqual({ kind: 'ctrl', key: '<C-i>' });
    expect(classifyInLevel({ key: 'Tab' }, jumps, 'insert').kind).toBe('other');
    expect(classifyInLevel({ key: 'Tab' }, ['j'], 'normal').kind).toBe('other');
  });
  it('leaves Shift+Tab, and Tab while an input method composes', () => {
    expect(classifyInLevel({ key: 'Tab', shiftKey: true }, jumps, 'normal').kind).toBe('other');
    expect(classifyInLevel({ key: 'Tab', code: 'Tab', isComposing: true }, jumps, 'normal').kind).not.toBe('ctrl');
    expect(classifyInLevel({ key: 'Process', code: 'Tab', keyCode: 229 }, jumps, 'normal').kind).not.toBe('ctrl');
  });
});

describe('parseNormal', () => {
  it('parses counts, operators, text objects and finds', () => {
    expect(parseNormal(['5', 'j'])).toEqual({ status: 'complete', parts: ['count', 'j'] });
    expect(parseNormal(['d', '2', 'w'])).toEqual({ status: 'complete', parts: ['d', 'count', 'w'] });
    expect(parseNormal(['d', 'd'])).toEqual({ status: 'complete', parts: ['dd'] });
    expect(parseNormal(['c', 'i', '"'])).toEqual({ status: 'complete', parts: ['c', 'i"'] });
    expect(parseNormal(['d', 'i', 'b'])).toEqual({ status: 'complete', parts: ['d', 'i('] });
    expect(parseNormal(['f'])).toEqual({ status: 'pending', parts: ['f'] });
    expect(parseNormal(['g', 'g'])).toEqual({ status: 'complete', parts: ['gg'] });
    expect(parseNormal(['g', 'x'])).toEqual({ status: 'invalid' });
    expect(parseNormal(['0'])).toEqual({ status: 'complete', parts: ['0'] });
    expect(parseNormal(['1', '0', 'j'])).toEqual({ status: 'complete', parts: ['count', 'j'] });
  });
});

describe('Ctrl commands', () => {
  const parts = (s: string, visual: boolean | 'block' = false) => {
    const r = parseNormal(parseKeys(s), false, visual);
    return r.status === 'invalid' ? 'invalid' : `${r.status}:${r.parts.join(' ')}`;
  };
  it('parses them as single keys, with counts where Vim repeats them', () => {
    expect(parseKeys('10<C-a>j')).toEqual(['1', '0', '<C-a>', 'j']);
    expect(parts('<C-r>')).toBe('complete:<C-r>');
    expect(parts('10<C-a>')).toBe('complete:count <C-a>');
    expect(parts('<C-d>')).toBe('complete:<C-d>');
    // In Vim a count changes the scroll size for good, and Ctrl-d is no motion for d.
    expect(parts('3<C-d>')).toBe('invalid');
    expect(parts('d<C-d>')).toBe('invalid');
    expect(parts('<C-d>', true)).toBe('complete:<C-d>');
    expect(parts('<C-a>', true)).toBe('invalid');
  });
  it('follows Visual block mode: I and A type, and only there', () => {
    expect(parts('I', 'block')).toBe('complete:I');
    expect(parts('I', true)).toBe('invalid');
    const uses = splitCommands(parseKeys('<C-v>3jIdd<Esc>x<C-v>jd'));
    expect(uses.map((u) => u.parts.join(' '))).toEqual(['<C-v>', 'count j', 'I', 'x', '<C-v>', 'j', 'd']);
  });
  it('are blocked where the level does not open them', () => {
    expect(new CommandGate(['j', '<C-d>']).feed('<C-u>', 'normal')).toEqual({ ok: false, reason: 'notAllowed', command: '<C-u>' });
    expect(new CommandGate(['j', '<C-d>']).feed('<C-d>', 'insert')).toEqual({ ok: false, reason: 'insertKey' });
  });
});

describe('CommandGate', () => {
  it('accepts allowed keys and Esc, blocks others', () => {
    const g = new CommandGate(['h', 'j', 'k', 'l']);
    expect(g.feed('h', 'normal')).toEqual({ ok: true });
    expect(g.feed('<Esc>', 'normal')).toEqual({ ok: true });
    expect(g.feed('w', 'normal')).toEqual({ ok: false, reason: 'notAllowed', command: 'w' });
    expect(g.feed('5', 'normal')).toEqual({ ok: false, reason: 'notAllowed', command: '5' });
    expect(g.feed('Z', 'normal')).toEqual({ ok: false, reason: 'unknown' });
  });
  it('lets d wait for dd, but blocks d + motion when only dd is allowed', () => {
    const g = new CommandGate(['dd', 'w']);
    expect(g.feed('d', 'normal', true).ok).toBe(true);
    expect(g.feed('w', 'normal', false)).toMatchObject({ ok: false, command: 'd' });
    expect(g.feed('d', 'normal', false).ok).toBe(true);
    expect(g.feed('w', 'normal', true).ok).toBe(true);
  });
  it('checks operator + text object combinations', () => {
    const g = new CommandGate(['c', 'iw', 'w']);
    expect(g.feed('c', 'normal').ok).toBe(true);
    expect(g.feed('i', 'normal', false).ok).toBe(true);
    expect(g.feed('w', 'normal', false).ok).toBe(true);
    expect(g.feed('c', 'normal', true).ok).toBe(true);
    expect(g.feed('i', 'normal', false).ok).toBe(true);
    expect(g.feed('"', 'normal', false)).toMatchObject({ ok: false, command: 'i"' });
  });
  it('lets any text through in Insert mode and the prompt', () => {
    const g = new CommandGate(['i']);
    for (const k of ['Z', '<Space>', '<BS>', '<CR>', '<Esc>']) expect(g.feed(k, 'insert').ok).toBe(true);
    expect(g.feed('<Tab>', 'insert')).toEqual({ ok: false, reason: 'insertKey' });
  });
  it('allows only listed Ex commands', () => {
    const g = new CommandGate(['x', ':wq']);
    expect(g.feed(':', 'normal').ok).toBe(true);
    expect(g.feed('<CR>', 'prompt', true, { kind: ':', text: 'wq' }).ok).toBe(true);
    expect(g.feed('<CR>', 'prompt', true, { kind: ':', text: 'q!' })).toEqual({ ok: false, reason: 'exNotAllowed', command: ':q!' });
    expect(new CommandGate(['x']).feed(':', 'normal').ok).toBe(false);
  });
  it('checks Visual mode keys: motions and objects grow the selection, d c y act at once', () => {
    const g = new CommandGate(['v', 'V', 'j', 'b', 'd', 'iw']);
    expect(g.feed('v', 'normal').ok).toBe(true);
    expect(g.feed('j', 'visual').ok).toBe(true);
    expect(g.feed('i', 'visual').ok).toBe(true);
    expect(g.feed('w', 'visual', false).ok).toBe(true);
    // e is not open here.
    expect(g.feed('e', 'visual')).toEqual({ ok: false, reason: 'notAllowed', command: 'e' });
    // y is not open, d is.
    expect(g.feed('y', 'visual')).toEqual({ ok: false, reason: 'notAllowed', command: 'y' });
    expect(g.feed('d', 'visual').ok).toBe(true);
    expect(g.feed('V', 'normal').ok).toBe(true);
    expect(g.feed('d', 'visual line').ok).toBe(true);
    expect(parseNormal(['d'], false, true)).toEqual({ status: 'complete', parts: ['d'] });
    expect(parseNormal(['d'], false, false)).toEqual({ status: 'pending', parts: ['d'] });
  });
  it('knows when a lone q stops a recording', () => {
    const g = new CommandGate(['x', 'j', 'q', '@']);
    expect(g.feed('q', 'normal', true).ok).toBe(true);
    expect(g.feed('a', 'normal', false).ok).toBe(true);
    expect(g.feed('x', 'normal', true).ok).toBe(true);
    expect(g.feed('q', 'normal', true).ok).toBe(true);
    expect(g.feed('@', 'normal', true).ok).toBe(true);
    expect(g.feed('a', 'normal', false).ok).toBe(true);
    // @@ is not open here.
    expect(g.feed('@', 'normal', true).ok).toBe(true);
    expect(g.feed('@', 'normal', false)).toEqual({ ok: false, reason: 'notAllowed', command: '@@' });
    expect(parseNormal(['q', '1'])).toEqual({ status: 'invalid' });
  });
  it('names substitute commands by their form', () => {
    expect(exName('s/a/b/')).toBe(':s');
    expect(exName(' s/a b/c/g ')).toBe(':s');
    expect(exName('substitute/a/b')).toBe(':s');
    expect(exName('%s/a/b/g')).toBe(':%s');
    expect(exName('wq')).toBe(':wq');
    const g = new CommandGate(['x', ':s']);
    expect(g.feed('<CR>', 'prompt', true, { kind: ':', text: 's/x/y/g' }).ok).toBe(true);
    expect(g.feed('<CR>', 'prompt', true, { kind: ':', text: '%s/x/y/g' })).toEqual({ ok: false, reason: 'exNotAllowed', command: ':%s/x/y/g' });
  });
});

describe('splitCommands', () => {
  it('splits Normal-mode commands and skips typed text', () => {
    const parts = (k: string) => splitCommands(parseKeys(k)).map((c) => c.parts.join('+'));
    expect(parts('f,;;F,')).toEqual(['f', ';', ';', 'F']);
    expect(parts('3wct,Hi<Esc>dd')).toEqual(['count+w', 'c+t', 'dd']);
    // Letters typed in Insert mode or in the prompt are not commands.
    expect(parts('iwow<Esc>x')).toEqual(['i', 'x']);
    // A `:` command is named by what was typed.
    expect(parts(':%s/a<BS>b/c/g<CR>x:wq<CR>')).toEqual([':%s', 'x', ':wq']);
    expect(parts(':s/a/b/<Esc>x')).toEqual([':', 'x']);
    // Macros: qa starts, a lone q stops; @a, @@ and a count.
    expect(parts('qaA;<Esc>jq3@a@@')).toEqual(['q', 'A', 'j', 'q', 'count+@', '@@']);
    expect(parts('qaxq@a')).toEqual(['q', 'x', 'q', '@']);
    // Visual mode: the selection commands, then Normal again (c starts typing).
    expect(parts('vjbhdx')).toEqual(['v', 'j', 'b', 'h', 'd', 'x']);
    expect(parts('viwecwide<Esc>x')).toEqual(['v', 'iw', 'e', 'c', 'x']);
    expect(parts('Vjy<Esc>vv$')).toEqual(['V', 'j', 'y', 'v', 'v', '$']);
    expect(parts('/dd<CR>n')).toEqual(['/', 'n']);
    expect(parts('ciwdog<Esc>daw')).toEqual(['c+iw', 'd+aw']);
    expect(splitCommands(parseKeys('xfa')).map((c) => [c.from, c.to])).toEqual([[0, 1], [1, 3]]);
  });
});

describe('splitCommands around prompts', () => {
  const parts = (s: string) => splitCommands(parseKeys(s)).map((c) => c.parts.join(' '));
  it('closes an empty prompt on Backspace', () => {
    expect(parts('/a<BS><BS>w')).toEqual(['/', 'w']);
    expect(parts(':<BS>x')).toEqual([':', 'x']);
  });
  it('skips the text typed after c and a search', () => {
    expect(parts('c/end<CR>wide<Esc>x')).toEqual(['c /', 'x']);
    expect(parts('c/end<Esc>x')).toEqual(['c /', 'x']);
  });
  it('stays in Visual mode after a search', () => {
    expect(parts('v/end<CR>dw')).toEqual(['v', '/', 'd', 'w']);
    expect(parts('v/end<Esc>dw')).toEqual(['v', '/', 'd', 'w']);
  });
});

describe('missedCommands', () => {
  it('lists commands the better path uses that the player did not', () => {
    expect(missedCommands(parseKeys('F,'), parseKeys(','))).toEqual([',']);
    expect(missedCommands(parseKeys('f,;;F,'), parseKeys('f,;;,'))).toEqual([',']);
    expect(missedCommands(parseKeys('llllll'), parseKeys('3w'))).toEqual(['count', 'w']);
    expect(missedCommands(parseKeys('fGi<BS><BS>Hi<Esc>'), parseKeys('fGct,Hi<Esc>'))).toEqual(['c', 't']);
    // Single steps only count when nothing better was missed; nothing is missed when the player used it all.
    expect(missedCommands(parseKeys('w'), parseKeys('jw$'), 3)).toEqual(['$']);
    expect(missedCommands(parseKeys('w'), parseKeys('jw'), 3)).toEqual(['j']);
    expect(missedCommands(parseKeys('www'), parseKeys('w'))).toEqual([]);
  });
});

describe('stage 16 commands: > <, gu gU, marks, registers, :g', () => {
  const parts = (s: string, visual = false) => {
    const r = parseNormal(parseKeys(s), false, visual);
    return r.status === 'invalid' ? 'invalid' : `${r.status}:${r.parts.join(' ')}`;
  };
  it('reads < and << as keys, not as a named key', () => {
    expect(parseKeys('j<<j>>')).toEqual(['j', '<', '<', 'j', '>', '>']);
    expect(parseKeys('<2j.<Esc>')).toEqual(['<', '2', 'j', '.', '<Esc>']);
    expect(parseKeys('<}<CR>')).toEqual(['<', '}', '<CR>']);
  });
  it('parses shifts, case operators, marks and registers', () => {
    expect(parts('>>')).toBe('complete:>>');
    expect(parts('3<<')).toBe('complete:count <<');
    expect(parts('<}')).toBe('complete:< }');
    expect(parts('>2j')).toBe('complete:> count j');
    expect(parts('g')).toBe('pending:g');
    expect(parts('gU')).toBe('pending:gU');
    expect(parts('gUiw')).toBe('complete:gU iw');
    expect(parts('gue')).toBe('complete:gu e');
    expect(parts('guu')).toBe('complete:guu');
    expect(parts('gug')).toBe('pending:gu');
    expect(parts('gugu')).toBe('complete:guu');
    expect(parts('gUU')).toBe('complete:gUU');
    expect(parts('gg')).toBe('complete:gg');
    expect(parts('gx')).toBe('invalid');
    expect(parts('ma')).toBe('complete:m');
    expect(parts('m1')).toBe('invalid');
    expect(parts("'a")).toBe("complete:'");
    expect(parts("d'a")).toBe("complete:d '");
    expect(parts('"')).toBe('pending:"');
    expect(parts('"0p')).toBe('complete:" p');
    expect(parts('"ayy')).toBe('complete:" yy');
    expect(parts('"ayiw')).toBe('complete:" y iw');
    expect(parts('"0p', true)).toBe('complete:" p');
    expect(parts('"%p')).toBe('invalid');
  });
  it('names :g, :g! and :v', () => {
    expect(exName('g/debug/d')).toBe(':g');
    expect(exName('g!/a/d')).toBe(':g');
    expect(exName('global/a/d')).toBe(':g');
    expect(exName('v/a/d')).toBe(':v');
  });
  it('the gate waits for a doubled form and blocks what is not open', () => {
    const g = new CommandGate(['j', '>>', 'guu']);
    expect(g.feed('>', 'normal')).toEqual({ ok: true });
    expect(g.feed('>', 'normal', false)).toEqual({ ok: true });
    expect(g.feed('g', 'normal')).toEqual({ ok: true });
    expect(g.feed('u', 'normal', false)).toEqual({ ok: true });
    expect(g.feed('w', 'normal', false)).toEqual({ ok: false, reason: 'notAllowed', command: 'gu' });
    const h = new CommandGate(['j', 'gg']);
    h.feed('g', 'normal');
    expect(h.feed('U', 'normal', false)).toEqual({ ok: false, reason: 'notAllowed', command: 'gU' });
  });
  it('splits commands with registers and marks', () => {
    expect(splitCommands(parseKeys('"ayyj"0pma\'a')).map((u) => u.parts.join(' '))).toEqual(['" yy', 'j', '" p', 'm', "'"]);
  });
});

describe('stage 17 commands: ? N gn cc, more text objects, :norm :sort', () => {
  const parts = (s: string) => {
    const r = parseNormal(parseKeys(s));
    return r.status === 'invalid' ? 'invalid' : `${r.status}:${r.parts.join(' ')}`;
  };
  it('parses them', () => {
    expect(parts('?')).toBe('complete:?');
    expect(parts('N')).toBe('complete:N');
    expect(parts('cgn')).toBe('complete:c gn');
    expect(parts('dgn')).toBe('complete:d gn');
    expect(parts('gn')).toBe('complete:gn');
    expect(parts('cc')).toBe('complete:cc');
    expect(parts('da"')).toBe('complete:d a"');
    expect(parts("ci'")).toBe("complete:c i'");
    expect(parts('dap')).toBe('complete:d ap');
    expect(parts('ci<')).toBe('complete:c i<');
    expect(parts('das')).toBe('complete:d as');
    expect(exName('%norm A;')).toBe(':norm');
    expect(exName('2,4norm I-')).toBe(':norm');
    expect(exName('sort')).toBe(':sort');
    expect(exName('sort!')).toBe(':sort');
  });
  it('knows which mode they leave', () => {
    const modes = splitCommands(parseKeys('ccx<Esc>gn<Esc>?a<CR>N'));
    expect(modes.map((u) => u.parts.join(' '))).toEqual(['cc', 'gn', '?', 'N']);
  });
});

describe('stage 20 commands: ge _ + - |, Y gv g~, @:, backtick', () => {
  const parts = (s: string, visual = false) => {
    const r = parseNormal(parseKeys(s), false, visual);
    return r.status === 'invalid' ? 'invalid' : `${r.status}:${r.parts.join(' ')}`;
  };
  it('parses the new motions, alone, with counts and after operators', () => {
    expect(parts('ge')).toBe('complete:ge');
    expect(parts('3gE')).toBe('complete:count gE');
    expect(parts('dge')).toBe('complete:d ge');
    expect(parts('_')).toBe('complete:_');
    expect(parts('2+')).toBe('complete:count +');
    expect(parts('-')).toBe('complete:-');
    expect(parts('12|')).toBe('complete:count |');
    expect(parts('d|')).toBe('complete:d |');
    expect(parts('`a')).toBe('complete:`');
    expect(parts('d`a')).toBe('complete:d `');
    expect(parts('`')).toBe('pending:`');
    expect(parts('ge', true)).toBe('complete:ge');
  });
  it('parses the new actions and the g~ operator', () => {
    expect(parts('Y')).toBe('complete:Y');
    expect(parts('@:')).toBe('complete:@:');
    expect(parts('gv')).toBe('complete:gv');
    expect(parts('g~w')).toBe('complete:g~ w');
    expect(parts('g~~')).toBe('complete:g~~');
    expect(parts('g~g~')).toBe('complete:g~~');
    expect(parts('g~')).toBe('pending:g~');
    expect(parts('dgv')).toBe('invalid');
  });
  it('knows which mode they leave', () => {
    // gv selects, so d acts at once; @: is one command.
    const uses = splitCommands(parseKeys('gvdY@:'));
    expect(uses.map((u) => u.parts.join(' '))).toEqual(['gv', 'd', 'Y', '@:']);
  });
  it('lets the gate pass g only into allowed g commands', () => {
    const gate = new CommandGate(['ge', 'h']);
    expect(gate.feed('g', 'normal').ok).toBe(true);
    expect(gate.feed('e', 'normal', false).ok).toBe(true);
    const g2 = new CommandGate(['ge', 'h']);
    expect(g2.feed('g', 'normal').ok).toBe(true);
    expect(g2.feed('v', 'normal', false)).toMatchObject({ ok: false, command: 'gv' });
  });
});

describe('stage 28: case keys in Visual mode', () => {
  it('needs gu, gU or g~ for u, U or ~ in Visual mode, and names the key pressed', () => {
    const gate = new CommandGate(['v', 'V', 'e', 'u', '~', 'd']);
    expect(gate.feed('u', 'visual')).toEqual({ ok: false, reason: 'notAllowed', command: 'u' });
    expect(gate.feed('U', 'visual line')).toEqual({ ok: false, reason: 'notAllowed', command: 'U' });
    expect(gate.feed('~', 'visual')).toEqual({ ok: false, reason: 'notAllowed', command: '~' });
    expect(gate.feed('d', 'visual')).toEqual({ ok: true });
    // In Normal mode u is still undo and ~ still flips one letter.
    expect(gate.feed('u', 'normal')).toEqual({ ok: true });
    expect(gate.feed('~', 'normal')).toEqual({ ok: true });
    const open = new CommandGate(['v', 'gu', 'gU', 'g~']);
    for (const k of ['u', 'U', '~']) expect(open.feed(k, 'visual')).toEqual({ ok: true });
  });

  it('names them as the matching operators', () => {
    expect(splitCommands(parseKeys('veU')).map((c) => c.parts)).toEqual([['v'], ['e'], ['gU']]);
    expect(splitCommands(parseKeys('Vuu')).map((c) => c.parts)).toEqual([['V'], ['gu'], ['u']]);
  });
});
