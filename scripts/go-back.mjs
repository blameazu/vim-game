/**
 * Goes back to an earlier version after a bad release (docs/going-back.md): makes one new commit that holds the
 * files of that version. It pushes nothing.
 *   node scripts/go-back.mjs <commit>            the site only; the server stays as it is
 *   node scripts/go-back.mjs <commit> --server   the server too
 */
import { execFileSync } from 'node:child_process';
import { rmSync, writeFileSync } from 'node:fs';

/** What is needed to deploy, check and go back again comes from the version of today. */
const KEEP = ['.github', 'docs/going-back.md', 'scripts/go-back.mjs', 'scripts/live-check.ts'];
/** While this file is there, the workflow leaves the server alone, also for the commits that follow. */
const STAYS = '.github/server-stays';
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const stop = (why) => {
  console.error(why);
  process.exit(1);
};

const [name, option] = process.argv.slice(2);
if (!name || (option && option !== '--server')) stop('Which version? node scripts/go-back.mjs <commit> [--server]');
process.chdir(git('rev-parse', '--show-toplevel'));
if (git('status', '--porcelain')) stop('There are changes that are not committed. Commit or stash them first.');
let commit;
try {
  commit = git('rev-parse', '--verify', `${name}^{commit}`);
  git('merge-base', '--is-ancestor', commit, 'HEAD');
} catch {
  stop(`${name} is not an earlier version of this branch.`);
}
const head = git('rev-parse', 'HEAD');
if (option && git('diff', commit, head, '--', 'server/schema.sql')) stop('The database has changed since that version. Look at server/schema.sql before the old server gets it.');

git('read-tree', '-u', '--reset', commit);
for (const path of KEEP) if (git('ls-tree', head, '--', path)) git('checkout', head, '--', path);
if (option) rmSync(STAYS, { force: true });
else writeFileSync(STAYS, 'The site went back to an earlier version and the server did not. While this file is here, a push does not deploy the server. See docs/going-back.md.\n');
git('add', '-A');
if (!git('status', '--porcelain')) stop('Nothing to do: the files are the same.');
const short = commit.slice(0, 7);
git('commit', '-q', '-m', `Go back to ${short}${option ? '' : ' (site only)'}`, '-m', `The files of ${short}, after a bad release. Undo with: git revert HEAD`);
console.log(`Made ${git('rev-parse', '--short', 'HEAD')}: the files of ${short}, ${option ? 'site and server' : 'the site only'}. Nothing is pushed yet.`);
