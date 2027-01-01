// Checks the game against a real Vim (needs `vim` on the PATH; Linux or WSL).
// Usage: npx vite-node scripts/compare-vim.ts [chapter]   every path of the main levels and real tasks gives the same text or reaches its targets
//        npx vite-node scripts/compare-vim.ts starter     the same with the settings the game suggests; NVIM=path/to/nvim checks Neovim
//        npx vite-node scripts/compare-vim.ts hints       the keys e2e/hints.spec.ts pressed after the last hint (HINTS_ALL=1 writes them down)
//        npx vite-node scripts/compare-vim.ts jumps       random jumps, Ctrl-o, Ctrl-i and gd against the motion model
//        npx vite-node scripts/compare-vim.ts endless [n] n movement rounds and n edit rounds of each move of endless practice
//        npx vite-node scripts/compare-vim.ts endless 300 cgn n.   only the rounds of these moves
//        OWN=file.txt npx vite-node scripts/compare-vim.ts endless [n]   the same on a text of your own, as pasted (stage 104)
//        npx vite-node scripts/compare-vim.ts endless 40 two   only rounds with two fixes in two places (stage 116)
//        npx vite-node scripts/compare-vim.ts endless 300 choice   n choice rounds, every way of each (stage 141)
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LEVELS, TASKS } from '../src/levels';
import { FRESH } from '../src/levels/fresh';
import { copied } from '../src/core/goals';
import { applyKeys, initialCursor } from '../src/core/motions';
import { STARTER } from '../src/core/realVim';
import type { Key, Level, Pos } from '../src/core/types';
import { EDIT_LADDER, LADDER, makeRound } from '../src/core/endless';
import { ONE_LINE_EDITS, OWN_TEXTS, makeEditRound, makeTwoPlaceRound, setOwnMark } from '../src/core/endlessEdit';
import { prepareOwnText } from '../src/core/ownText';
import { makeChoiceRound } from '../src/core/endlessChoice';
import { KATA_TEXTS, rng } from '../src/levels/kata';
import { LONG_TEXTS, MORE_TEXTS } from '../src/levels/endlessTexts';

interface Case {
  text: readonly string[];
  start: Pos;
  /** Each entry is typed on its own, and the state after it is reported. */
  keys: readonly string[];
  /** Indent by braces, which `=` needs. */
  cindent?: boolean;
  clipboard?: string;
}
interface State {
  clipboard: string;
  line: number;
  ch: number;
  text: string[];
}

const SCRIPT = `
" autoindent is what S and cc keep the indent with; Neovim and nearly every vimrc turn it on.
set nocompatible autoindent startofline ignorecase smartcase shiftwidth=2 expandtab nrformats= backspace=indent,eol,start
" The game's window is 12 lines high.
set scroll=6
let s:out = []
for c in json_decode(join(readfile('CASES'), ''))
  enew!
  let &l:cindent = get(c, 'cindent', 0)
  let @c = get(c, 'clipboard', '')
  call setline(1, c.text)
  let &undolevels = &undolevels
  call cursor(c.start.line + 1, c.start.ch + 1)
  clearjumps
  let @/ = ''
  let r = []
  for k in c.keys
    silent! call feedkeys(k, 'xt')
    call add(r, {'line': line('.') - 1, 'ch': charcol('.') - 1, 'text': getline(1, '$'), 'clipboard': @c})
  endfor
  call add(s:out, r)
endfor
call writefile([json_encode(s:out)], 'OUT')
qa!
`;

const NVIM = process.env.NVIM;
const STARTING = process.argv[2] === 'starter';
const GAME_SETTINGS = /^" autoindent is[^]*?backspace=.*$/m;

function runVim(cases: readonly Case[]): State[][] {
  const dir = mkdtempSync(join(tmpdir(), 'vim-'));
  try {
    const file = (n: string) => join(dir, n);
    writeFileSync(file('cases'), JSON.stringify(cases));
    const script = STARTING ? SCRIPT.replace(GAME_SETTINGS, () => `${STARTER[NVIM ? 'nvim' : 'vim'].text}\n" Half a screen depends on the window anyway (defaults.vim keeps 5 lines around the cursor).\nset scrolloff=0`) : SCRIPT;
    writeFileSync(file('run.vim'), script.replace('CASES', file('cases')).replace('OUT', file('out')));
    // Not Ex mode (-e): there `:s///c` would read its answers as whole lines.
    spawnSync(NVIM ?? 'vim', [...(NVIM ? ['--headless', '--clean'] : ['-u', 'NONE', '-i', 'NONE']), '-n', '-S', file('run.vim')], { timeout: 120_000, stdio: 'ignore', env: { ...process.env, TERM: 'dumb' } });
    return JSON.parse(readFileSync(file('out'), 'utf8')) as State[][];
  } finally {
    rmSync(dir, { recursive: true });
  }
}

/** The bytes Vim reads for a key of the game. */
const raw = (k: Key): string => {
  if (k === '<Esc>') return '\x1b';
  if (k === '<CR>') return '\r';
  if (k === '<BS>') return '\x7f';
  if (k === '<Space>') return ' ';
  const ctrl = /^<C-(.)>$/.exec(k);
  return ctrl ? String.fromCharCode(ctrl[1]!.charCodeAt(0) - 96) : k;
};

/** Vim without a display has no clipboard, so register c stands in for it. */
const clipboardAsC = (keys: string): string => keys.replaceAll('"+', '"c').replaceAll('\x12+', '\x12c');

function compareLevels(chapter?: number, played?: readonly { id: string; keys: Key[] }[]): number {
  // Levels that start with an undo history are left out: Vim has no history to undo.
  const paths = [...LEVELS, ...TASKS, ...FRESH].filter((l) => (chapter === undefined || l.chapter === chapter) && !(l.kind === 'edit' && (l.undoFrom || l.history || l.requireWq))).flatMap((l) =>
    (played ? played.filter((p) => p.id === l.id).map((p) => p.keys) : [l.recommended.keys, l.best.keys, ...(l.alike ? [l.alike] : []), ...((l.kind === 'edit' && l.ways) || []).map((w) => w.keys)]).map((keys) => ({ level: l, keys })),
  );
  // What was typed before the level starts is typed in Vim too, and has to leave the same text and cursor.
  const before = (l: Level) => (l.kind === 'edit' && l.before) || null;
  const out = runVim(paths.map(({ level, keys }) => ({ text: (before(level) ?? level).text, start: (before(level) ?? level).start, keys: [...(before(level) ? [before(level)!.keys.map(raw).join('')] : []), clipboardAsC(keys.map(raw).join(''))], cindent: level.allowed.includes('='), ...(level.kind === 'edit' && level.clipboard ? { clipboard: level.clipboard } : {}) })));
  let bad = 0;
  paths.forEach(({ level, keys }, i) => {
    const end = out[i]!.at(-1)!;
    const begin = before(level) ? out[i]![0]! : null;
    const begun = !begin || (begin.text.join('\n') === level.text.join('\n') && begin.line === level.start.line && begin.ch === level.start.ch);
    const goal = level.kind === 'move' ? level.goals.at(-1)! : null;
    const ok = goal ? end.line === goal.line && end.ch === goal.ch : level.kind === 'edit' && end.text.join('\n') === level.target.join('\n') && copied(level, end.clipboard);
    if (ok && begun) return;
    bad++;
    console.log(level.id, keys.join(''), begun ? '' : 'STARTS DIFFERENTLY', JSON.stringify(goal ? { line: end.line, ch: end.ch } : end.text));
  });
  console.log(`${paths.length - bad} of ${paths.length} paths end the same in Vim`);
  return bad;
}

function compareJumps(): number {
  const texts = [
    ['a b', '', 'c (d)', '', 'e', 'f'],
    ['function add(a, b) {', '  return [a, b].map((x) => x * 2);', '}', '', 'if (ok) { run(); }', '', 'add(a); run(b)'],
    ['# total', 'def total(items):', '    s = 0', '    for i in items:', '        s += i', '', '    return s', '', 'print("total", total(items)) // s'],
    ['int a;', '', 'int f(int a)', '{', '  a = b; /* b */', '  b = "a";', '  return a + b;', '}', '', 'int b = a;', '{ b }'],
  ];
  const commands = 'G gg 2G 4G } { j k w $ n * gd gd <C-o> <C-o> <C-o> <C-i> <C-i> 2<C-o> 2<C-i>'.split(' ');
  let seed = 11;
  const rand = (n: number) => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return Math.floor((seed / 0x80000000) * n);
  };
  const split = (c: string) => c.match(/<[^>]+>|./g)!;
  const cases = Array.from({ length: 4000 }, () => {
    const text = texts[rand(texts.length)]!;
    const line = rand(text.length);
    return { text, start: { line, ch: rand(Math.max(1, text[line]!.length)) }, commands: Array.from({ length: 9 }, () => commands[rand(commands.length)]!) };
  });
  const out = runVim(cases.map((c) => ({ text: c.text, start: c.start, keys: c.commands.map((x) => split(x).map(raw).join('')) })));
  let bad = 0;
  cases.forEach((c, i) => {
    let s = initialCursor(c.start);
    for (let k = 0; k < c.commands.length; k++) {
      s = applyKeys(c.text, s, split(c.commands[k]!));
      const vim = out[i]![k]!;
      if (vim.line === s.line && vim.ch === s.ch) continue;
      if (++bad <= 10) console.log(JSON.stringify(c.text), c.start, c.commands.slice(0, k + 1).join(' '), 'game', s.line, s.ch, 'vim', vim.line, vim.ch);
      return;
    }
  });
  console.log(`${cases.length - bad} of ${cases.length} jump sequences are the same in Vim`);
  return bad;
}

/** Endless practice (stage 65): every shown shortest path reaches the target, or makes the text, in Vim too. */
function compareEndless(n: number, only: readonly string[] = []): number {
  const wanted = (focus: string) => only.length === 0 || only.includes(focus);
  const random = rng(65);
  // A text of the player's own (stage 104): its pieces instead of the game's texts, without what cannot be on them.
  const own = process.env.OWN ? prepareOwnText(readFileSync(process.env.OWN, 'utf8')) : null;
  if (own && 'problem' in own) throw new Error(`${process.env.OWN}: ${own.problem}`);
  if (own) setOwnMark(own.chunks, own.mark);
  const texts = own ? own.chunks : [...KATA_TEXTS, ...MORE_TEXTS];
  const onOwn = (focus: string) => !own || (focus !== '<C-d>' && focus !== '<C-u>' && !OWN_TEXTS.has(focus as never));
  const rounds: { what: string; text: readonly string[]; start: Pos; keys: Key[]; goal?: Pos; target?: readonly string[] }[] = [];
  for (const focus of LADDER.filter((f) => !only.includes('two') && !only.includes('choice') && wanted(f)).filter(onOwn)) {
    for (let i = 0; i < n; i++) {
      const long = !own && (focus === '<C-d>' || focus === '<C-u>' || (focus === 'gg' && i % 2 === 0));
      const pool = long ? LONG_TEXTS : texts;
      const text = pool[Math.floor(random() * pool.length)]!;
      const r = makeRound(text, { line: 0, ch: 0 }, LADDER, focus, random);
      if (r) rounds.push({ what: `move ${focus}`, text: r.text, start: r.start, keys: r.best, goal: r.goal });
    }
  }
  const two = only.includes('two') || only.includes('choice');
  for (const focus of EDIT_LADDER.filter((f) => !two && wanted(f)).filter(onOwn)) {
    for (let i = 0; i < n; i++) {
      const r = makeEditRound(texts, focus, EDIT_LADDER, LADDER, random);
      if (r) rounds.push({ what: `edit ${focus}`, text: r.text, start: r.start, keys: r.best, target: r.target });
    }
  }
  // Two fixes in two places (stage 116), for a player who has mastered the edits.
  // Choice rounds (stage 141): every way, not only the fewest keys, must make the text right.
  if (only.includes('choice'))
    for (let i = 0; i < n; i++) {
      const r = makeChoiceRound(texts, EDIT_LADDER, LADDER, random);
      if (r) for (const w of r.ways) rounds.push({ what: `choice ${w.skill}`, text: r.text, start: r.start, keys: w.keys, target: r.target });
    }
  for (const focus of only.includes('two') ? [...ONE_LINE_EDITS] : []) {
    for (let i = 0; i < n; i++) {
      const r = makeTwoPlaceRound(texts, focus, EDIT_LADDER, LADDER, random);
      if (r) rounds.push({ what: `two ${focus}+${r.also}`, text: r.text, start: r.start, keys: r.best, target: r.target });
    }
  }
  const out = runVim(rounds.map((r) => ({ text: r.text, start: r.start, keys: [r.keys.map(raw).join('')] })));
  let bad = 0;
  rounds.forEach((r, i) => {
    const end = out[i]![0]!;
    const ok = r.goal ? end.line === r.goal.line && end.ch === r.goal.ch : end.text.join('\n') === r.target!.join('\n');
    if (ok) return;
    if (++bad <= 20) console.log(r.what, r.keys.join(''), JSON.stringify(r.text), r.start, 'vim', JSON.stringify(r.goal ? { line: end.line, ch: end.ch } : end.text));
  });
  console.log(`${rounds.length - bad} of ${rounds.length} endless rounds end the same in Vim`);
  return bad;
}

const arg = process.argv[2];
process.exitCode = (arg === 'endless' ? compareEndless(Number(process.argv[3] ?? 20), process.argv.slice(4)) : arg === 'jumps' ? compareJumps() : arg === 'hints' ? compareLevels(undefined, readFileSync('test-results-hints.jsonl', 'utf8').trim().split('\n').map((l) => JSON.parse(l) as { id: string; keys: Key[] })) : compareLevels(arg && !STARTING ? Number(arg) : undefined)) ? 1 : 0;
