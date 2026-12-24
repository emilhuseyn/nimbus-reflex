# Devpost submission draft: Nimbus Reflex

Working draft of the Devpost form for the Cloud9 x JetBrains "Sky's The Limit" Hackathon 2026. Lines marked
**[PENDING]** wait for Emil: the public repo and switching the video to Public. Nothing here is submitted yet.

## Form fields

- **Project name:** Nimbus Reflex
- **Elevator pitch (max 200 characters):** A 60-second aim and decision drill for a Cloud9 booth: flick, track and
  decide, mouse only, no tutorial, with a live daily leaderboard on a second screen that needs no Wi-Fi.
- **Category:** Category 3: Event Mini Game
- **Code repository:** https://github.com/emilhuseyn/nimbus-reflex (public, MIT licence) **[PENDING: made public]**
- **Working demo:** https://emilhuseyn.github.io/nimbus-reflex/ (game) and `/board.html` (leaderboard)
  **[PENDING: GitHub Pages after the repo is public]**
- **Demo video (YouTube, public, under 3 minutes):** https://youtu.be/dfqqcw97wKo (2:37) **[PENDING: Unlisted now, switched to Public at "public et"]**
- **Bonus prize link (Best AI-Powered Workflow Story):** https://github.com/emilhuseyn/nimbus-reflex/blob/main/AI_SHOWCASE.md **[PENDING]**
- **Built with:** typescript, vite, canvas, vitest, playwright, junie **[add webstorm only if it gets used]**

## About the project

### The problem

A booth game has to work for a stranger who has 90 seconds in a queue, and it has to survive a full day of
strangers without staff help. Most aim trainers test one skill, need a tutorial screen, and assume someone resets
them. A booth also cannot trust its Wi-Fi.

### Who it is for

Fans at a Cloud9 booth or offline event, and the booth staff who run it all day.

### What it does

| Step | Time | What the player does | What it trains |
|---|---|---|---|
| Countdown | 3 s | Hand on the mouse | |
| Round 1: Flick | 20 s | Click each target before its ring runs out; targets live shorter as the round goes | Flick speed and accuracy |
| Round 2: Track | 20 s | Hold the button and keep the crosshair on a target that speeds up | Tracking |
| Round 3: Decide | 20 s | Click the orange diamonds, leave the blue circles alone | Target discrimination under time pressure |
| Results | | Score, tier, median reaction time, accuracy, time on target; initials and SAVE | |

- About 68 seconds per player, then back to the title screen by itself.
- **Live leaderboard without a network**: `board.html` on a second monitor redraws the moment a player saves.
  Scores live in the browser's `localStorage` and the game signals the board through a `BroadcastChannel`.
- **Fair daily board**: everyone on the same day gets the same target pattern (the seed is the date).
- **Colour-blind safe**: threats and allies differ in shape as well as colour.
- **Skill profile against today's players**: the results screen ranks the run's flick (median reaction time),
  track (time on target) and decide (click accuracy) against everyone who saved a score today: Top 10%, Top 25%,
  above, at or below today's median, and names the strongest skill. Fewer than 5 players today: "Not enough
  players yet today". Older saved scores still load. Built with Junie (below).

### Methodology write-up

The design started from the booth, not from the genre:

1. **One minute, three skills.** Splitting the minute into flick, track and decide gives every player a moment
   they are good at and a profile to compare, besides the total.
2. **Rules that need no tutorial.** Each round starts with one sentence, and the controls never change: point
   and click, or hold.
3. **The same test for everyone today**, so the daily board is a contest and not luck.
4. **Logic separate from drawing.** `src/session.ts` has no DOM, so the exact game the booth runs is played by a
   bot in tests. `tests/soak.test.ts` plays 500 simulated players of mixed skill back to back on one board and
   checks that every run ends on time, nothing leaks between players and the board stays bounded (score spread on
   that run: p10 4,039, median 6,449, p90 10,650). That is how the timings and tier thresholds were set.
5. **No server.** The board is two browser windows sharing storage.
6. **Booth safety.** No input for 10 s ends a run without saving; the initials screen saves as `---` after 25 s;
   the board keeps at most 1,000 entries and survives corrupt or blocked storage. A Playwright test drives two full
   runs in a row in Chromium with the board open in a second tab and checks the live update.

### JetBrains tools: what each one did

- **Junie (JetBrains' AI coding agent), Junie CLI 26.12.2:** built the skill profile from the prompt in
  `docs/junie/01-skill-profile.prompt.md`: a pure module `src/skill-profile.ts`, per-round stats stored on new
  leaderboard entries while old ones still load, the results-screen panel, 7 unit tests and a browser test that
  checks the panel sits beside the unchanged initials controls.
- **Junie code review (`junie --review`):** reviewed that change and returned "Needs changes" with two real bugs:
  ranks left the current player out of today's population (so labels overstated rank), and impossible flick
  times were not filtered. It reproduced both with throwaway tests.
- **Junie again:** fixed both findings and added boundary tests. After that: 19 unit tests (including the
  500-player soak), 2 browser tests and the build pass.
- Every prompt and Junie's own unedited report are in `docs/junie/`, with session IDs, models and cost (about
  USD 0.48 for the three runs).

### How it was built, and by whom (AI disclosure)

Nearly all of the code in this repository was written by AI coding agents, not typed by hand.

- **Version 1** (game, leaderboard, soak and browser tests, 18 November 2026) was written by Claude Code,
  Anthropic's AI coding agent, from a brief written for this category.
- **The skill profile** (24 December 2026) was written by Junie, JetBrains' AI coding agent, then reviewed by
  Junie's code review agent and fixed by Junie. The three Junie CLI runs were started by Claude Code, acting as
  Emil's operator, on Emil's machine under his JetBrains account (JetBrains AI Ultimate). Emil did not type the
  Junie prompts. Claude Code wrote the prompts, checked Junie's changes, re-ran the tests and committed them.
- **Emil Huseynov** chose to enter and decided who runs Junie and which data to use. On his instruction the
  operator set up his JetBrains account, licences and Junie login. On 24 December 2026 he reviewed the
  skill profile running in the browser and approved it. He watched the demo video and
  approved it the same day.
- The demo video is a scripted screen recording of the running app (Playwright) with on-screen captions written
  by Claude Code. No AI-generated voice. [PENDING: Emil may add his own voice.]

### Challenges

- Making "walk away mid-run" safe: every screen has its own timeout, and a test proves the next player always
  gets a clean start.
- Setting tier thresholds from data instead of guesses: the soak test's score spread decided them.

### What's next

- A staff screen with today's stats per hour, to plan prize draws.
- A controller-only mode for console booths.

### Credits and notices

Code and art are original. Nimbus Reflex is not affiliated with or endorsed by Riot Games or Cloud9 and uses no
Riot names, art or assets. MIT licence.
