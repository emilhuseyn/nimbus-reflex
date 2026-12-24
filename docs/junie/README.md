# Junie sessions

Junie is JetBrains' AI coding agent. These are the Junie runs that built and reviewed the skill profile on the
results screen. Each run has the exact prompt (`*.prompt.md`) and Junie's own final report, unedited
(`*.result.md`).

## How Junie was run

Junie CLI 26.12.2, non-interactive mode, in this repository, on Emil Huseynov's Windows machine and under his
JetBrains account (JetBrains AI Ultimate). The runs were started by Claude Code, Anthropic's AI coding agent,
acting as Emil's operator; Emil did not type these prompts. The operator wrote the prompts, then checked Junie's
changes, re-ran the tests and committed them. Command used for each run:

```
cat <prompt file> | junie --skip-update-check --share-anonymous-statistics=false \
  --output-format json --json-output-file <run>/output.json --log-prompt-usage
```

The review run added `--review`, which starts Junie's code review agent.

## Runs (24 December 2026, Baku time)

| # | What | Junie session | Time | Models | Cost (USD) |
|---|---|---|---|---|---|
| 01 | Build the skill profile | `session-261224-013454-1mja` | 01:34-01:44 | gpt-6.1-terra, gpt-6-luna | 0.19 |
| 02 | Code review of 01 (`--review`) | `session-261224-014744-14ot` | 01:47-01:51 | gpt-6.1-terra, gpt-6-luna, gpt-5.4-nano | 0.19 |
| 03 | Fix the two review findings | `session-261224-015150-19ud` | 01:51-01:59 | gpt-6.1-terra, gpt-6-luna | 0.10 |

## What happened

1. **Build.** Junie added `src/skill-profile.ts` (a pure module), stored per-round stats on new leaderboard
   entries while still reading old ones, drew the profile on the results screen, and added 7 unit tests and a
   browser test that checks the profile is drawn next to the unchanged initials controls.
2. **Review.** Junie's review agent returned "Needs changes" with two findings: the percentile left the current
   player out of today's population, so labels overstated rank (P2), and impossible flick times were not
   filtered out (P3). It reproduced both with throwaway tests, then deleted them.
3. **Fix.** Junie counted the current run in the population, kept the median as the saved players' median,
   capped valid flick times at the longest target lifetime, and added boundary tests.

After run 03 the operator re-ran everything: 19 unit tests (including the 500-player soak), 2 browser tests and
the production build all pass. The booth browser test regenerated its screenshots in `e2e/shots/`. Junie's skill
profile test writes its screenshot to `test-results/`; the operator copied that file to `e2e/shots/skill-profile.png`
by hand.

Before the repository went public the operator replaced that screenshot: it showed an instant bot run (0 ms
reactions, a three-way tie). The operator added a third browser test by hand that plays a run at human speed
(270-410 ms reactions, some misses) against six sample players saved earlier the same day and writes
`e2e/shots/skill-profile.png` directly.
