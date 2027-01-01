# Vim Path Coach

[繁體中文](README.zh-TW.md)

Learn Vim by playing. Levels are short and teach one command at a time. After each one, the path coach
shows which keys you wasted, a better path, and why.

**Play now: https://blameazu.github.io/vim-game/** (free, no account, in a desktop browser with a keyboard)

![The result of a level: the coach says that www reaches the first target in 3 keys instead of pressing l 6 times](shots/en-result.png)

## What you get

- **Start from zero.** The first five levels teach typing, deleting, undoing, saving and getting out of Vim.
- **161 levels in 32 chapters**, from `h j k l` to text objects, macros, Visual mode, registers and the Ctrl commands. Already know some? Start from any chapter.
- **Real keys in a real editor.** You press the same keys as in Vim, and `:wq` and `Ctrl-v` are typed for real.
- **Endless practice.** One target after another, picked for your weakest moves. The daily set gives everyone the same 25 rounds, with a link to race a friend.
- **47 real tasks**: fix JSON, rename a variable, sort imports, fix a commit message.
- **Two daily puzzles and a daily shortest path**, the same for everyone.
- **A way over to real Vim**: how to open and leave it, what is different, and a cheat sheet of what you learned.
- English and Traditional Chinese. Works offline and can be installed. Progress stays in your browser; an account is optional and only syncs devices.

| A level | The daily set |
|---|---|
| ![A level: jump by words to three numbered targets](shots/en-level.png) | ![The daily set: speed, efficiency and how far ahead of a friend you are](shots/en-daily.png) |

Found something wrong or confusing? Use "Report a problem with this level" at the bottom of any level, or
[open an issue](https://github.com/blameazu/vim-game/issues).

## Run

Needs Node 20 or newer.

```sh
npm install
npm run dev          # http://localhost:5173
```

## Test

```sh
npx playwright install chromium   # once
npm run typecheck
npm test             # unit tests: game logic, level data, solver
npm run test:e2e     # every level typed live in the real editor, offline mode
npm run build
```

## Deploy

`npm run build` writes a static site to `dist/`. Any static host works. The game needs no backend;
accounts and feedback appear only when the build sets `VITE_API_URL` to the server below.
For a sub-path (for example GitHub Pages at `/vim-path-coach/`), build with
`npx vite build --base=/vim-path-coach/`.

### GitHub Pages

`.github/workflows/pages.yml` runs the type check, unit tests and e2e tests on every push and pull request,
then builds with `--base=/<repository name>/` and deploys `main` (or `master`) to GitHub Pages.

1. Create a GitHub repository and push this project.
2. In the repository settings, under Pages, set Source to "GitHub Actions".
3. The site appears at `https://<user>.github.io/<repository name>/`.

Every screen has its own address (`/levels/<id>`, `/leaderboard`, `/profile/settings`, ...). The build writes
`404.html` as a copy of the game, so GitHub Pages opens those addresses directly. Pages worth sharing
(`/endless/daily`, `/chapters`, `/real-vim`, ...) get their own file with a title, a description and a preview
picture, because chat apps and search engines skip an address that answers 404: see `src/site/pages.ts`.
The site's address comes from `SITE_URL` (the workflow sets it).

### Accounts and feedback server

`server/` is a Cloudflare Worker with a D1 database (free plan): sign-up with a username and password
(no email; a recovery code instead), cloud saves that the game merges, a public leaderboard, and feedback. Setup steps, in
Traditional Chinese: `docs/backend-setup.md`. The GitHub Pages build reads the address from the
repository variable `API_URL`.

Stored: usernames, salted hashes of passwords, recovery codes and sessions, the progress JSON, feedback
(message, level, language, browser), leaderboard scores (public, with the username), anonymous level totals from players
who said yes (starts, finishes and quits per level, total keys, hints, 3-star finishes; no account and no keys pressed),
and IP addresses for rate limits for a day. Deleting an account
deletes its progress, scores and sessions.

The server replays every movement-level score with the same model the game uses; only plays that use
the allowed commands and finish on the last key count as checked. Editing-level scores cannot be replayed
there; only impossible ones are refused.

## Guides

Pages that answer one question each, for people who search: [cheat sheet](https://blameazu.github.io/vim-game/guide/cheat-sheet), [exit Vim](https://blameazu.github.io/vim-game/guide/exit-vim), [delete](https://blameazu.github.io/vim-game/guide/delete), [copy and paste](https://blameazu.github.io/vim-game/guide/copy-paste), [search and replace](https://blameazu.github.io/vim-game/guide/search-replace), [text objects](https://blameazu.github.io/vim-game/guide/text-objects). Their text is in `src/site/guides.ts`; after a change, `npx vite-node scripts/guides-vim.ts` types every command in a real Vim.

## Notes

- Levels are data in `src/levels/`. Interface text is in `src/i18n/en.ts` and `src/i18n/zh-TW.ts`; level text translations are in `src/i18n/zh-TW-levels.ts` (`npx vite-node scripts/level-strings.ts` lists every level text).
- The editor is CodeMirror 6 with `@replit/codemirror-vim`. A few behaviors are patched to match real Vim; see `src/editor/vimSetup.ts`.
- `npx vite-node scripts/solve.ts [level id]` prints the solver's shortest paths for movement levels.
- `scripts/shots.ts` takes the pictures in `shots/` and the link previews in `public/` from the real game.

## Project docs (Traditional Chinese)

- `CLAUDE.md`: product, game and test rules for every change
- `PLAN.md`: how the work is planned; each stage is a file in `docs/stages/`
- `docs/assessment.md`: where the project stands and what to do next
- `docs/decisions.md`: decisions and their reasons, one file per topic in `docs/decisions/`
- `docs/questions.md`: what is waiting for the owner's decision
- `docs/playtest-kit.md`: one message that asks a friend to try the game, and what to do with the answers
- `docs/backend-setup.md`, `docs/art.md`; finished plans and proposals in `docs/archive/`
