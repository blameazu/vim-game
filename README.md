# Vim Path Coach

A browser game that teaches Vim beginners to move and edit with fewer keys.
After each level, the path coach shows which keys were wasted, a better path, and why.

**Play it:** https://blameazu.github.io/vim-game/ (desktop browser with a keyboard)

- 42 levels in 9 chapters, from surviving Insert mode to `.` repeat
- Daily challenge (beginner and advanced, the same for everyone each UTC day) with a shareable result
- Review of commands you tend to leave out, with simple spaced repetition
- 10 real tasks (fix JSON, rename a variable, sort imports, ...)
- Stats, progress export and import
- A Modal monk who grows with you: XP and rank from your plays, command mastery on a dojo map, cosmetic rewards, and a pure terminal mode
- English and Traditional Chinese (follows the browser; switch on the home screen)
- Works offline and can be installed (PWA). Progress stays in your browser (localStorage).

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

`npm run build` writes a static site to `dist/`. Any static host works; no backend is needed.
For a sub-path (for example GitHub Pages at `/vim-path-coach/`), build with
`npx vite build --base=/vim-path-coach/`.

### GitHub Pages

`.github/workflows/pages.yml` runs the type check, unit tests and e2e tests on every push and pull request,
then builds with `--base=/<repository name>/` and deploys `main` (or `master`) to GitHub Pages.

1. Create a GitHub repository and push this project.
2. In the repository settings, under Pages, set Source to "GitHub Actions".
3. The site appears at `https://<user>.github.io/<repository name>/`.

## Notes

- Levels are data in `src/levels/`. Interface text is in `src/i18n/en.ts` and `src/i18n/zh-TW.ts`; level text translations are in `src/i18n/zh-TW-levels.ts` (`npx vite-node scripts/level-strings.ts` lists every level text).
- The editor is CodeMirror 6 with `@replit/codemirror-vim`. A few behaviors are patched to match real Vim; see `src/editor/vimSetup.ts`.
- `npx vite-node scripts/solve.ts [level id]` prints the solver's shortest paths for movement levels.
