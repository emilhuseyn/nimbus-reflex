# Nimbus Reflex

A 60-second aim and decision drill for a Cloud9 booth. Mouse only, no tutorial, one run per player, and a live
leaderboard on a second screen that works without Wi-Fi.

Entry for Category 3 (Event Mini Game) of the Cloud9 x JetBrains "Sky's The Limit" Hackathon 2026.

- **Live demo:** https://emilhuseyn.github.io/nimbus-reflex/ (game) and
  https://emilhuseyn.github.io/nimbus-reflex/board.html (leaderboard screen, open it in a second tab)
- **Demo video (2:37):** https://youtu.be/dfqqcw97wKo

![Results screen with today's skill profile](e2e/shots/skill-profile.png)

## How a run goes

| Step | Time | What the player does | What it trains |
|---|---|---|---|
| Countdown | 3 s | Nothing, get the hand on the mouse | |
| Round 1: Flick | 20 s | Click each target before its ring runs out. Targets get shorter-lived as the round goes. | Flick speed and accuracy |
| Round 2: Track | 20 s | Hold the button and keep the crosshair on a target that moves faster and faster | Tracking |
| Round 3: Decide | 20 s | Click the orange diamonds, leave the blue circles alone | Target discrimination under time pressure |
| Results | | See score, tier, median reaction time, accuracy, time on target, and a skill profile against today's players. Pick initials with the arrows and press SAVE. | |

About 68 seconds in total, then the game goes back to the title screen by itself.

### Skill profile against today's players

The results screen ranks each skill of the run against everyone who saved a score today: flick (median
reaction time), track (time on target) and decide (click accuracy). Each gets "Top 10%", "Top 25%", "Above",
"At" or "Below today's median", and the player's strongest skill is named. The current run counts as one of
today's players. With fewer than 5 saved players today it says "Not enough players yet today". Scores saved before
this feature still load; they simply have no per-round stats to compare.

Threats and allies differ in shape as well as colour (diamond with "!" against a double ring), so the decide round
works for colour-blind players too.

### Scoring

| Event | Points |
|---|---|
| Flick hit | 100 + up to 225 for speed (faster than 450 ms) |
| Click on empty space | -25 in Flick, -10 in Decide |
| Track | 1 point per 10 ms on target |
| Threat hit | 150 + up to 150 for speed (faster than 600 ms) |
| Ally hit | -200 |
| Threat left to expire | -50 |
| Ally left alone | +25 |

Tiers use cloud names: Stratus, Cumulus (4,500), Cirrus (7,000), Nimbus (10,000).

## Booth setup

1. Open `index.html` (the game) full screen on the player monitor.
2. Open `board.html` on the second monitor, in the same browser and profile.
3. That is all. Scores live in the browser's `localStorage`. The game tells the board to redraw through a
   `BroadcastChannel`, so the board updates the moment a player saves, with no server and no network.

Every player on the same day gets the same target pattern (the seed is the date), so the daily board is fair.

Staff keys on the board screen: `Ctrl+Shift+E` downloads the board as JSON, `Ctrl+Shift+X` clears today after a
confirm. `M` on the game screen mutes the sound.

## Made for repeated booth use

- **A walk-away never blocks the line.** No input for 10 s during a round ends the run without saving. The
  initials screen saves as `---` after 25 s. The "saved" screen returns to the title after 6 s.
- **Clean reset.** Each run is a fresh `Session` object. Nothing from one player carries into the next.
- **Bounded storage.** The board keeps at most 1,000 entries, today's first, and survives corrupt or blocked
  storage (the run still finishes).
- **Fixed logical resolution** (1600x900, letterboxed), so it looks the same on any booth monitor.

Tested two ways:

- `tests/soak.test.ts` plays 500 simulated players of mixed skill back to back on one board and checks that
  every run ends on time, no targets or events leak, and the board stays bounded. Score spread on that run:
  p10 4,039, median 6,449, p90 10,650.
- `e2e/booth.spec.ts` drives the real game in Chromium with the board open in a second tab: two full runs in a
  row, initials, save, live board update, back to the title, plus a check that the skill profile is drawn beside
  the unchanged initials controls, and a human-paced run against six sample players for the skill profile
  screenshot. Screenshots are in `e2e/shots/`.

## Run it

```bash
npm install
npm run dev        # game at http://localhost:5173, board at /board.html
npm test           # unit and soak tests (Vitest)
npm run e2e        # browser tests (Playwright, Chromium)
npm run build      # static files in dist/, ready for any web host or a USB stick
```

## Methodology

The category asks for a game a fan can pick up in a queue, that tests a skill competitive players actually use,
and that survives a full day of strangers. So the design started from the booth, not from the genre:

1. **One minute, three skills.** Aim trainers usually test one thing. Splitting the minute into flick, track and
   decide gives every player a moment they are good at and a profile to compare (reaction time, accuracy, time
   on target) besides the total.
2. **Rules that need no tutorial.** Each round starts with one sentence. The controls never change: point and
   click, or hold.
3. **The same test for everyone today.** A date seed makes the daily board a real contest instead of luck.
4. **Logic separate from drawing.** `src/session.ts` has no DOM, so the exact game the booth runs can be played
   by a bot thousands of times in tests. That is how the timing, the scoring spread and the tier thresholds were
   set and checked.
5. **No server.** A booth network is the first thing to fail, so the board is two browser windows sharing
   storage.

## JetBrains tools

- **Junie (JetBrains' AI coding agent), through Junie CLI:** built the skill profile (`src/skill-profile.ts`,
  per-round stats on new leaderboard entries, the results-screen panel, 7 unit tests and a browser test).
- **Junie code review (`junie --review`):** reviewed that change and found two real bugs: ranks left the current
  player out of the population, and impossible flick times were not filtered. Junie then fixed both and added
  boundary tests.

Each run's prompt and Junie's own unedited report are in [`docs/junie/`](docs/junie/). The Junie runs were
started by an AI agent (Claude Code) on Emil's machine under his JetBrains account, as described there.

## How it was built (AI disclosure)

Nearly all of the code here was written by AI coding agents. Version 1 (game, leaderboard, soak and browser
tests, 18 November 2026) was written by Claude Code, Anthropic's coding agent. The skill profile was added on
24 December 2026 by Junie, JetBrains' coding agent, in Junie CLI runs that Claude Code started; see
`docs/junie/`. `AGENTS.md` holds the guidelines both agents follow.

## Credits

Code and art are original. The game is not affiliated with or endorsed by Riot Games and uses no Riot names,
art or assets. MIT licence.
