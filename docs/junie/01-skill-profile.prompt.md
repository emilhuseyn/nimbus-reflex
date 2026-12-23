Read AGENTS.md first and follow it.

On the results screen of Nimbus Reflex, show a short skill profile against today's players: for flick (median reaction time), track (time on target) and decide (accuracy), say whether this run is in the top 10%, top 25%, above or below today's median, and name the player's strongest skill today. Use only today's leaderboard entries. If an entry does not yet store a per-round stat that the profile needs, store it from now on in a way that still reads entries saved earlier. With fewer than 5 entries today, say "Not enough players yet today" instead of percentiles.

Keep the logic in a pure module with Vitest tests. Keep tests/soak.test.ts and the e2e test passing, and keep the results screen readable at 1600x900 (the initials picker and SAVE must stay where they are). Run npm test, npm run e2e and npm run build. Do not commit; leave the changes in the working tree.

When done, summarise what you built, the files changed and the test results.
