# AI-powered workflow story: Nimbus Reflex

> This write-up was drafted by Claude Code (Anthropic's AI coding agent) from the real session logs in
> `docs/junie/`. Emil Huseynov read it and approved it on 24 December 2026, without edits of his own.

## The short version

Two AI coding agents built this booth game. The most useful moment was Junie's code review catching two bugs in
the feature Junie had just written, before anyone played it.

- **Claude Code** (Anthropic) wrote version 1 in November 2026: the three-round game, the offline leaderboard,
  a 500-player soak test and a browser test.
- **Junie** (JetBrains) added the skill profile on 24 December 2026, then **Junie's code review agent** found two
  real bugs in that feature, and Junie fixed them.
- A single file, `AGENTS.md`, gave both agents the same commands and the same booth rules.

## Why the workflow looks like this

A booth game has two kinds of requirements: what the player sees, and what keeps the booth running for a whole
day (timeouts, clean reset, bounded storage). The second kind is easy for an agent to break without noticing. So
the rules that protect it were written down once in `AGENTS.md`, and every change had to pass three gates before
it counted as done: `npm test` (unit tests plus the 500-player soak), `npm run e2e` (two players back to back in
a real browser with the board in a second tab) and `npm run build`.

## The Junie runs

All three runs used Junie CLI 26.12.2 in non-interactive mode, under Emil's JetBrains account (JetBrains AI
Ultimate). Claude Code started them, acting as Emil's operator; Emil did not type the prompts.

| Run | What Junie did | Time | Cost |
|---|---|---|---|
| 01 Build | Added `src/skill-profile.ts`, stored per-round stats on new leaderboard entries while keeping old ones readable, drew the panel, wrote 7 unit tests and a browser test | 10 min | USD 0.19 |
| 02 Review (`junie --review`) | Returned "Needs changes" with two findings, each reproduced with a throwaway test it then deleted | 4 min | USD 0.19 |
| 03 Fix | Fixed both findings and added boundary tests | 7 min | USD 0.10 |

## What the review caught

1. **Ranks left the current player out (P2).** The first version compared a run only against players already
   saved today. A run better than all 5 saved players showed "Top 10%", but counted honestly it is 1st of 6,
   which is the top 17%. The label flattered the player. The fix counts the current run as one of today's
   players.
2. **Impossible flick times were trusted (P3).** A corrupted or hand-edited leaderboard entry with a reaction
   time longer than any target can live would still shape everyone's ranking. The fix accepts flick times only
   from 0 up to the longest possible target lifetime.

Neither bug broke a test or the build. Both were the kind a player would never report and a booth would show
all day. That is the case for a separate review run after the build run: a fresh review session reads the
finished diff without the build session's assumptions.

## What did not go perfectly

- Junie's review was focused: it ran the profile tests and the type check, but not the full browser test, to
  avoid overwriting screenshots. The full suite was re-run after the fix (19 unit tests, 2 browser tests,
  build).
- Junie's run 03 (fix) report mentioned whitespace warnings from `git diff --check`; the files turned out to be clean.

## Numbers

- 3 Junie runs, about 21 minutes of agent time, about USD 0.48 of JetBrains AI credit.
- 19 unit tests (including the 500-player soak) and 2 browser tests pass after the change.
- Prompts, Junie's own unedited reports, session IDs and models: [`docs/junie/`](docs/junie/).
