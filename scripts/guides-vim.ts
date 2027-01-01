// Types every command of the guides (src/site/guides.ts) in a real Vim and compares what happens with what the page
// says. Needs `vim` on the PATH (Linux or WSL).   npx vite-node scripts/guides-vim.ts [slug]
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { GUIDES, type Effect, type Leaving } from '../src/site/guides';

const dir = mkdtempSync(join(tmpdir(), 'guides-'));
const file = join(dir, 'file.txt');
const out = join(dir, 'out.json');

const NAMED: Record<string, string> = { '<Esc>': '\x1b', '<CR>': '\r', '<C-v>': '\x16', '<C-r>': '\x12', '<C-o>': '\x0f' };
const raw = (keys: string) => keys.replace(/<(?:Esc|CR|C-.)>/g, (k) => NAMED[k]!);

/** A Vim as it comes, without a configuration, typing from a script. */
function vim(text: string, keys: string) {
  writeFileSync(file, `${text}\n`);
  writeFileSync(join(dir, 'keys'), keys, 'latin1');
  rmSync(out, { force: true });
  const r = spawnSync('vim', ['--clean', '--not-a-term', '-T', 'xterm', '-n', '-s', join(dir, 'keys'), file], { timeout: 5000, stdio: ['pipe', 'ignore', 'ignore'], killSignal: 'SIGKILL' });
  if (r.error && (r.error as NodeJS.ErrnoException).code === 'ENOENT') throw r.error;
}

/** A command as it is typed: Enter after `:` `/` `?`, and Ctrl as the page writes it. */
const typed = (keys: string) => (/^[:/?]/.test(keys) ? `${keys}<CR>` : keys.replace(/^Ctrl-(.)$/, '<C-$1>'));

function checkEffect(keys: string, e: Effect): string | null {
  const at = e.from.indexOf('¦');
  if (at < 0) return 'no cursor in the example';
  const before = e.from.slice(0, at).split('\n');
  const start = `:call cursor(${before.length}, ${before.at(-1)!.length + 1})\r`;
  const report = `\x1b:call writefile([json_encode({'text': getline(1, '$'), 'line': line('.'), 'col': charcol('.'), 'copy': @@})], '${out}')\r:qa!\r`;
  vim(e.from.replace('¦', ''), start + raw(e.type ?? typed(keys)) + report);
  if (!existsSync(out)) return 'Vim did not get to the end';
  const now = JSON.parse(readFileSync(out, 'utf8')) as { text: string[]; line: number; col: number; copy: string };
  if (e.copies !== undefined && now.copy !== e.copies) return `copies ${JSON.stringify(now.copy)}`;
  if (e.to === undefined) return e.copies === undefined ? 'nothing to compare with' : null;
  const lines = now.text.map((l, i) => (e.to!.includes('¦') && i === now.line - 1 ? `${l.slice(0, now.col - 1)}¦${l.slice(now.col - 1)}` : l)).join('\n');
  return lines === e.to ? null : `gives ${JSON.stringify(lines)}`;
}

function checkLeaving(keys: string, l: Leaving): string | null {
  // Whoever is still in Vim afterwards writes this file.
  vim('one', `${l.unchanged ? '' : 'ixx\x1b'}${raw(typed(keys))}:call writefile([], '${out}')\r:qa!\r`);
  const leaves = !existsSync(out);
  const saves = readFileSync(file, 'utf8') !== 'one\n';
  return leaves === l.leaves && saves === l.saves ? null : `leaves: ${leaves}, saves: ${saves}`;
}

let count = 0;
let wrong = 0;
for (const g of GUIDES.filter((g) => !process.argv[2] || g.slug === process.argv[2])) {
  for (const b of g.body) {
    if (!('rows' in b)) continue;
    for (const r of b.rows) {
      const e = r.demo ?? r.check;
      const fault = e ? checkEffect(r.keys, e) : r.leaving ? checkLeaving(r.keys, r.leaving) : 'nothing to check';
      count++;
      if (!fault) continue;
      wrong++;
      console.log(`${g.slug} ${r.keys} (${r.does.en}): ${fault}, the page says ${JSON.stringify(e?.to ?? e?.copies ?? r.leaving)}`);
    }
  }
}
rmSync(dir, { recursive: true, force: true });
console.log(`${count} commands typed in Vim, ${wrong} not as the page says.`);
process.exit(wrong ? 1 : 0);
