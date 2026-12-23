Read AGENTS.md first and follow it.

A Junie code review of the uncommitted skill-profile change found two issues. Fix both in the working tree:

1. P2: Percentile ranks omit the current player, so the labels overstate a player's rank. Count the current run as part of today's population when computing its rank (for example, a run better than all 5 saved players today is 1st of 6, not 1st of 5), and keep the median as today's saved players' median. Update the tests so they show the corrected labels, including the boundary cases for Top 10% and Top 25%.
2. P3: Impossible flick durations affect comparisons. Treat a flick median reaction time as valid only when it is a finite number from 0 up to the longest possible target lifetime in the flick round (use the constants in src/session.ts), for both the current run and stored entries. Add a test with an impossible stored value.

Keep the logic in src/skill-profile.ts, keep old leaderboard entries readable, and run npm test, npm run e2e and npm run build. Do not commit; leave the changes in the working tree. When done, summarise the fixes and the test results.
