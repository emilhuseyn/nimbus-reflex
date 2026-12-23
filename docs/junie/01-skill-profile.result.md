# Junie result: Add Daily Skill Profiles to the Results Screen

Junie session `session-261224-013454-1mja`. Text below is Junie's own final report, unedited.

Built a today-only results-screen skill profile with backward-compatible per-round statistics.

### Changes
- Added comparison logic and tests in `src/skill-profile.ts` and `tests/skill-profile.test.ts`.
- Updated `src/session.ts`, `src/leaderboard.ts`, `src/main.ts`, and `e2e/booth.spec.ts`; legacy entries remain readable.
- Skills with insufficient comparable data are marked unavailable rather than guessed.

### Verification
- `npm test`: 17 passed, including soak.
- `npm run e2e`: 2 passed; `npm run build`: passed.
