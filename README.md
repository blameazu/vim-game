# Vim Path Coach

A browser game that teaches Vim beginners to move and edit with fewer keys.
After each level, the path coach shows which keys were wasted, a better path, and why.

**Play it:** https://blameazu.github.io/vim-game/ (desktop browser with a keyboard)

- 101 levels in 24 chapters (0 to 23), from surviving Insert mode to `:s`, macros, Visual mode, `*`, indenting, case, marks, registers, `:g`, `cgn`, more text objects, `:norm`, `:sort`, `ge`, `+` `-`, `|`, `X` `s` `Y` `g~` and `@:`
- Free practice: sample text with every command you have learned, no goal and no score
- Daily challenge (beginner and advanced, the same for everyone each UTC day) with a shareable result
- Daily shortest: one puzzle a day with a proven shortest path, unlimited tries, and a server-checked board
- Review of commands you tend to leave out, with simple spaced repetition
- 27 real tasks (fix JSON, rename a variable, sort imports, quiet the logs with :s, ...)
- Stats, settings and the account on one page (Me)
- A Modal monk who grows with you: XP and rank from your plays, command mastery on a dojo map, cosmetic rewards, and a pure terminal mode
- English and Traditional Chinese (follows the browser; switch under Me > Settings)
- Works offline and can be installed (PWA). Progress stays in your browser (localStorage).
- Optional account to sync progress between devices, and an in-game feedback form (when the build has an API address)

## Run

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

Every screen has its own address (`/levels/<id>`, `/leaderboard`, `/profile/settings`, ...). The build copies
`index.html` to `404.html`, so GitHub Pages opens those addresses directly.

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
the allowed commands and finish on the last key count as checked. Editing-level scores are shown as
not checked.

## Notes

- Levels are data in `src/levels/`. Interface text is in `src/i18n/en.ts` and `src/i18n/zh-TW.ts`; level text translations are in `src/i18n/zh-TW-levels.ts` (`npx vite-node scripts/level-strings.ts` lists every level text).
- The editor is CodeMirror 6 with `@replit/codemirror-vim`. A few behaviors are patched to match real Vim; see `src/editor/vimSetup.ts`.
- `npx vite-node scripts/solve.ts [level id]` prints the solver's shortest paths for movement levels.

## Project docs (Traditional Chinese)

- `CLAUDE.md`: product, game and test rules for every change
- `PLAN.md`: progress and the next directions to choose from
- `docs/assessment.md`: where the project stands and what to do next
- `docs/decisions.md`: decisions and their reasons, by topic
- `docs/questions.md`: what is waiting for the owner's decision
- `docs/backend-setup.md`, `docs/art.md`; finished plans and proposals in `docs/archive/`
