# AGENTS.md

Guidelines for coding agents (Junie, JetBrains Air agents, Claude Code) working on Nimbus Reflex.

## Project

A 60-second aim and decision drill for a Cloud9 booth, with an offline live leaderboard on a second screen.
TypeScript, Vite, canvas, no UI framework. Entry for Category 3 of the Cloud9 x JetBrains "Sky's The Limit"
Hackathon 2026.

## Commands

- `npm install`
- `npm test` - Vitest unit and soak tests (`tests/`)
- `npm run e2e` - Playwright browser test (`e2e/`), game and board in two tabs
- `npm run build` - type check and static build into `dist/`
- `npm run dev` - game on http://localhost:5173, board on /board.html

All of `npm test`, `npm run e2e` and `npm run build` must pass before a change is done.

## Rules

- `src/session.ts` holds the game logic with no DOM, so tests can play thousands of runs. Keep it that way:
  new rules and stats go into pure modules with Vitest tests; `src/main.ts` and `src/render.ts` only draw.
- Booth safety is a feature: every screen must time out back to the title, a run must never block the line,
  and storage must stay bounded and survive corrupt or blocked `localStorage`. `tests/soak.test.ts` must pass.
- The leaderboard storage key carries a version (`nimbus-reflex.v1.entries` in `src/leaderboard.ts`). A change
  to the stored entry shape must still read entries saved earlier the same day.
- Logical resolution is 1600x900 (letterboxed). Text must stay readable at that size.
- Original names and art only. No Riot Games names, art, sounds or assets.
