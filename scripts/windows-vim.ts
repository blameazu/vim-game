/**
 * Compare src/core/windows.ts with real Vim: random Ctrl-W commands, the layout after each one.
 * Needs `vim` on the PATH. Run: npx vite-node scripts/windows-vim.ts [sequences]
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WINDOW_COMMANDS, layoutText, panes, parseLayout, runWindow, type WindowCommand } from '../src/core/windows';

const COUNT = Number(process.argv[2] ?? 1000);
const dir = mkdtempSync(join(tmpdir(), 'windows-vim-'));
let seed = 7;
const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n;

const runs = Array.from({ length: COUNT }, () => {
  const cmds: WindowCommand[] = [];
  let s = parseLayout('0');
  const ours: string[] = [];
  for (let i = 0; i < 12; i++) {
    // More splits and moves than closes, or there is seldom a layout to move in.
    const c = (rnd(3) === 0 ? 'vs'[rnd(2)] : WINDOW_COMMANDS[rnd(WINDOW_COMMANDS.length)]) as WindowCommand;
    if ((c === 'v' || c === 's') && panes(s.layout).length >= 6) continue;
    if (c === 'o' && rnd(4) !== 0) continue;
    cmds.push(c);
    s = runWindow(s, c);
    // Name each window by its id, as the script does in Vim.
    const named = structuredClone(s);
    for (const p of panes(named.layout)) p.file = String(p.id);
    ours.push(layoutText(named));
  }
  return { cmds, ours };
});

writeFileSync(
  join(dir, 'run.vim'),
  `set nocp noswf lines=121 columns=241 laststatus=2
func! Show(l, top)
  if a:l[0] ==# 'leaf'
    return getwinvar(a:l[1], 'n') . (a:l[1] == win_getid() ? '*' : '')
  endif
  let t = join(map(copy(a:l[1]), 'Show(v:val, 0)'), a:l[0] ==# 'row' ? '|' : '/')
  return a:top ? t : '(' . t . ')'
endfunc
let out = []
for cmds in json_decode(join(readfile('${join(dir, 'cmds.json')}'), ''))
  silent! only
  let w:n = 0
  let next = 1
  let steps = []
  for c in cmds
    silent! exe "normal! \\<C-w>" . c
    if c ==# 'v' || c ==# 's'
      let w:n = next
      let next += 1
    endif
    call add(steps, Show(winlayout(), 1))
  endfor
  call add(out, steps)
endfor
call writefile([json_encode(out)], '${join(dir, 'out.json')}')
qa!
`,
);
writeFileSync(join(dir, 'cmds.json'), JSON.stringify(runs.map((r) => r.cmds)));
writeFileSync(join(dir, 'in.txt'), Array.from({ length: 200 }, (_, i) => `line ${i}`).join('\n'));
execFileSync('vim', ['-u', 'NONE', '-i', 'NONE', '-n', '-es', '-N', '-S', join(dir, 'run.vim'), join(dir, 'in.txt')], { stdio: 'ignore', timeout: 60_000, env: { ...process.env, TERM: 'xterm' } });
const vim = JSON.parse(readFileSync(join(dir, 'out.json'), 'utf8')) as string[][];

let steps = 0;
let bad = 0;
runs.forEach((r, i) => {
  const at = r.ours.findIndex((t, j) => t !== vim[i]![j]);
  steps += at < 0 ? r.ours.length : at;
  if (at < 0) return;
  bad++;
  if (bad <= 15) console.log(`${r.cmds.slice(0, at).join('')} then ${r.cmds[at]}: from ${r.ours[at - 1]} game ${r.ours[at]} Vim ${vim[i]![at]}`);
});
console.log(`${COUNT} sequences, ${steps} equal steps, ${bad} sequences differ`);
process.exitCode = bad ? 1 : 0;
