// Booth soak: 500 simulated players back to back on one leaderboard.
// Checks that every run ends on time, state never leaks from one player to the next, and memory stays bounded.

import { describe, expect, it } from "vitest";
import { Leaderboard, MAX_ENTRIES, MemoryStore } from "../src/leaderboard";
import { mulberry32 } from "../src/rng";
import { RUN_MS, Session } from "../src/session";

interface Bot {
  skill: number; // 0..1
  rng: () => number;
}

function play(seed: number, bot: Bot): Session {
  const s = new Session(seed);
  const pending = new Map<number, number>(); // target id -> time to click
  let t = 0;
  while (!s.done) {
    s.update(16);
    t += 16;
    if (s.phase === "flick" || s.phase === "decide") {
      for (const target of s.targets) {
        if (pending.has(target.id)) continue;
        const spareAlly = target.kind === "ally" && bot.rng() < 0.6 + 0.35 * bot.skill;
        pending.set(target.id, spareAlly ? Infinity : s.time + 260 + (1 - bot.skill) * 420 + bot.rng() * 150);
      }
      for (const target of [...s.targets]) {
        const due = pending.get(target.id) ?? Infinity;
        if (s.time >= due) {
          const off = (1 - bot.skill) * 70 * (bot.rng() - 0.5);
          s.pointerDown(target.x + off, target.y + off);
          s.pointerUp();
        }
      }
      if (bot.rng() < 0.002 * (1 - bot.skill)) {
        s.pointerDown(bot.rng() * 1600, 200 + bot.rng() * 600);
        s.pointerUp();
      }
    } else if (s.phase === "track") {
      const p = s.trackPosition();
      const drift = (1 - bot.skill) * 90;
      s.pointerMove(p.x + drift * Math.sin(t / 300), p.y + drift * Math.cos(t / 410));
      if (!s.pointer.down) s.pointerDown(s.pointer.x, s.pointer.y);
    }
    if (t > RUN_MS + 1000) throw new Error("run did not end");
  }
  return s;
}

describe("booth soak", () => {
  it("500 players in a row: every run ends, results are sane, the board stays bounded", () => {
    const lb = new Leaderboard(new MemoryStore());
    const rng = mulberry32(2026);
    const scores: number[] = [];
    for (let i = 0; i < 500; i++) {
      const bot = { skill: rng(), rng: mulberry32(1000 + i) };
      const s = play(123456, bot);
      const r = s.result();
      expect(Number.isFinite(r.score)).toBe(true);
      expect(r.accuracy).toBeGreaterThanOrEqual(0);
      expect(r.accuracy).toBeLessThanOrEqual(1);
      expect(r.track.ratio).toBeLessThanOrEqual(1);
      expect(s.targets.length).toBe(0);
      expect(s.events.length).toBeLessThan(400);
      scores.push(r.score);
      lb.add({ initials: "BOT", score: r.score, day: "2026-11-19", at: `2026-11-19T00:00:${String(i).padStart(4, "0")}Z`, reactionMs: r.reactionMedianMs, accuracy: r.accuracy });
    }
    expect(lb.all().length).toBeLessThanOrEqual(MAX_ENTRIES);
    scores.sort((a, b) => a - b);
    const p10 = scores[Math.floor(scores.length * 0.1)];
    const p90 = scores[Math.floor(scores.length * 0.9)];
    // Skill must separate players: the spread is what makes a leaderboard worth chasing.
    expect(p90 - p10).toBeGreaterThan(1500);
    console.log(`soak scores p10=${p10} p50=${scores[250]} p90=${p90} max=${scores[499]}`);
  });
});
