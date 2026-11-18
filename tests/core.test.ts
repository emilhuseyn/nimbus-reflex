import { describe, expect, it } from "vitest";
import { Leaderboard, MAX_ENTRIES, MemoryStore, STORE_KEY, cleanInitials } from "../src/leaderboard";
import { dayKey, daySeed, mulberry32 } from "../src/rng";
import { SCORE, flickHitPoints, median, threatHitPoints, tierFor, trackPoints } from "../src/scoring";
import { DURATION, RUN_MS, Session } from "../src/session";

describe("rng", () => {
  it("is deterministic per seed and stays in [0, 1)", () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    for (let i = 0; i < 1000; i++) {
      const x = a();
      expect(x).toBe(b());
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });

  it("gives every player on one day the same seed, and a new one the next day", () => {
    expect(dayKey(new Date(2026, 10, 19, 23, 59))).toBe("2026-11-19");
    expect(daySeed("2026-11-19")).toBe(daySeed("2026-11-19"));
    expect(daySeed("2026-11-19")).not.toBe(daySeed("2026-11-20"));
  });
});

describe("scoring", () => {
  it("rewards faster hits and never goes below the base", () => {
    expect(flickHitPoints(0)).toBe(SCORE.flickHit + SCORE.flickSpeedWindowMs / 2);
    expect(flickHitPoints(200)).toBeGreaterThan(flickHitPoints(400));
    expect(flickHitPoints(5000)).toBe(SCORE.flickHit);
    expect(threatHitPoints(5000)).toBe(SCORE.threatHit);
    expect(trackPoints(1000)).toBe(100);
  });

  it("takes a median and maps tiers", () => {
    expect(median([])).toBe(0);
    expect(median([300, 100, 200])).toBe(200);
    expect(median([100, 200])).toBe(150);
    expect(tierFor(0).name).toBe("Stratus");
    expect(tierFor(99999).name).toBe("Nimbus");
  });
});

describe("leaderboard", () => {
  it("cleans initials", () => {
    expect(cleanInitials("ab")).toBe("AB-");
    expect(cleanInitials("e<m>il")).toBe("EMI");
  });

  it("ranks by score, keeps days apart and survives bad storage", () => {
    const store = new MemoryStore();
    const lb = new Leaderboard(store);
    expect(lb.add({ initials: "AAA", score: 100, day: "2026-11-19", at: "2026-11-19T10:00:00Z", reactionMs: 300, accuracy: 1 })).toBe(1);
    expect(lb.add({ initials: "BBB", score: 300, day: "2026-11-19", at: "2026-11-19T10:01:00Z", reactionMs: 300, accuracy: 1 })).toBe(1);
    expect(lb.add({ initials: "CCC", score: 200, day: "2026-11-19", at: "2026-11-19T10:02:00Z", reactionMs: 300, accuracy: 1 })).toBe(2);
    lb.add({ initials: "OLD", score: 999, day: "2026-11-18", at: "2026-11-18T10:00:00Z", reactionMs: 300, accuracy: 1 });
    expect(lb.top("2026-11-19", 10).map((e) => e.initials)).toEqual(["BBB", "CCC", "AAA"]);
    expect(lb.top(null, 1)[0].initials).toBe("OLD");
    lb.clearDay("2026-11-19");
    expect(lb.top("2026-11-19", 10)).toEqual([]);
    store.setItem(STORE_KEY, "{not json");
    expect(lb.all()).toEqual([]);
  });

  it("stays bounded", () => {
    const lb = new Leaderboard(new MemoryStore());
    for (let i = 0; i < MAX_ENTRIES + 200; i++) {
      lb.add({ initials: "ZZZ", score: i, day: "2026-11-19", at: `2026-11-19T10:00:${String(i).padStart(5, "0")}Z`, reactionMs: 300, accuracy: 1 });
    }
    expect(lb.all().length).toBe(MAX_ENTRIES);
    expect(lb.top("2026-11-19", 1)[0].score).toBe(MAX_ENTRIES + 199);
  });
});

describe("session", () => {
  it("runs start to finish in the planned time with no input", () => {
    const s = new Session(daySeed("2026-11-19"));
    let t = 0;
    while (!s.done && t < RUN_MS + 5000) {
      s.update(16);
      t += 16;
    }
    expect(s.done).toBe(true);
    expect(t).toBeGreaterThanOrEqual(RUN_MS);
    expect(t).toBeLessThan(RUN_MS + 200);
    const r = s.result();
    expect(r.flick.hits).toBe(0);
    expect(r.flick.expired).toBeGreaterThan(10);
    expect(r.decide.threatMissed).toBeGreaterThan(5);
    expect(r.accuracy).toBe(0);
    expect(RUN_MS).toBeLessThan(3 * 60 * 1000);
  });

  it("scores a hit, a miss, an ally hit and track time", () => {
    const s = new Session(7);
    const step = (ms: number) => {
      for (let i = 0; i < ms; i += 10) s.update(10);
    };
    step(DURATION.countdown + DURATION["intro-flick"] + 400);
    expect(s.phase).toBe("flick");
    const t = s.targets[0];
    s.pointerDown(t.x, t.y);
    s.pointerUp();
    expect(s.result().flick.hits).toBe(1);
    s.pointerDown(-500, -500);
    s.pointerUp();
    expect(s.result().flick.misses).toBe(1);
    step(DURATION.flick + DURATION["intro-track"]);
    expect(s.phase).toBe("track");
    const before = s.score;
    for (let i = 0; i < 100; i++) {
      const p = s.trackPosition();
      s.pointerDown(p.x, p.y);
      s.update(10);
    }
    s.pointerUp();
    expect(s.score).toBeGreaterThan(before + 80);
    step(DURATION.track + DURATION["intro-decide"]);
    expect(s.phase).toBe("decide");
    let ally = s.targets.find((x) => x.kind === "ally");
    for (let i = 0; i < 2000 && !ally; i++) {
      s.update(10);
      ally = s.targets.find((x) => x.kind === "ally");
    }
    expect(ally).toBeDefined();
    if (ally) s.pointerDown(ally.x, ally.y);
    expect(s.result().decide.allyHits).toBe(1);
  });
});
