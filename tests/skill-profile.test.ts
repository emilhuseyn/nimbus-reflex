import { describe, expect, it } from "vitest";
import { Leaderboard, MemoryStore, STORE_KEY, type Entry } from "../src/leaderboard";
import { buildSkillProfile, skillStatsFromResult, type SkillStats } from "../src/skill-profile";
import { DURATION, Session } from "../src/session";

const day = "2026-11-19";
const stats = (flickReactionMs: number | null, trackOnTargetMs: number, decideAccuracy: number): SkillStats => ({
  flickReactionMs, trackOnTargetMs, decideAccuracy,
});
const entry = (skillStats?: SkillStats, entryDay = day): Entry => ({
  initials: "AAA", score: 100, day: entryDay, at: `${entryDay}T10:00:00Z`, reactionMs: 300, accuracy: 1, skillStats,
});

describe("today's skill profile", () => {
  it("requires five entries from today, not past days or the current unsaved run", () => {
    const players = [...Array(4).fill(entry(stats(300, 1000, 0.5))), entry(stats(300, 1000, 0.5), "2026-11-18")];
    expect(buildSkillProfile(stats(200, 2000, 0.8), players, day)).toEqual({ kind: "insufficient" });
  });

  it("ranks lower flick times and higher tracking and decision accuracy, naming the strongest", () => {
    const players = Array.from({ length: 10 }, (_, i) => entry(stats(100 + i * 100, 1000 + i * 1000, i / 10)));
    const profile = buildSkillProfile(stats(50, 9500, 0.55), players, day);
    expect(profile.kind).toBe("ready");
    if (profile.kind !== "ready") return;
    expect(profile.skills.flick?.label).toBe("Top 10%");
    expect(profile.skills.flick?.rank).toBe(1 / 11);
    expect(profile.skills.track?.label).toBe("Top 25%");
    expect(profile.skills.track?.rank).toBe(2 / 11);
    expect(profile.skills.decide?.label).toBe("Above today's median");
    expect(profile.strongest).toEqual(["flick"]);
  });

  it("includes the current player at the Top 10% and Top 25% boundaries", () => {
    const compare = (saved: number, better: number) => {
      const players = Array.from({ length: saved }, (_, i) => entry(stats(i < better ? 100 : 500, 1000, 0.5)));
      const profile = buildSkillProfile(stats(300, 1000, 0.5), players, day);
      return profile.kind === "ready" ? profile.skills.flick : null;
    };
    expect(compare(5, 0)).toEqual({ label: "Top 25%", rank: 1 / 6 });
    expect(compare(8, 0)).toEqual({ label: "Top 25%", rank: 1 / 9 });
    expect(compare(9, 0)).toEqual({ label: "Top 10%", rank: 1 / 10 });
    expect(compare(7, 1)).toEqual({ label: "Top 25%", rank: 2 / 8 });
    expect(compare(6, 1)).toEqual({ label: "Above today's median", rank: 2 / 7 });
  });

  it("handles median, below median, ties, and equal strongest skills without arbitrary tie-breaking", () => {
    const players = Array.from({ length: 5 }, (_, i) => entry(stats(100 + i * 100, 1000 + i * 1000, i / 4)));
    const profile = buildSkillProfile(stats(300, 2000, 0.5), players, day);
    expect(profile.kind).toBe("ready");
    if (profile.kind !== "ready") return;
    expect(profile.skills.flick?.label).toBe("At today's median");
    expect(profile.skills.track?.label).toBe("Below today's median");
    expect(profile.skills.decide?.label).toBe("At today's median");
    expect(profile.strongest).toEqual(["flick", "decide"]);

    const tied = buildSkillProfile(stats(300, 1000, 0.5), Array(5).fill(entry(stats(300, 1000, 0.5))), day);
    expect(tied.kind).toBe("ready");
    if (tied.kind === "ready") expect(tied.skills.flick).toEqual({ label: "At today's median", rank: 1 });

    const between = buildSkillProfile(stats(350, 1000, 0.5), players, day);
    expect(between.kind).toBe("ready");
    if (between.kind === "ready") expect(between.skills.flick).toEqual({ label: "Below today's median", rank: 4 / 6 });
  });

  it("rejects impossible flick durations for current and saved players", () => {
    const validPlayers = [0, 100, 200, 300, 1200].map((reaction) => entry(stats(reaction, 1000, 0.5)));
    const impossible = entry(stats(1201, 1000, 0.5));
    const profile = buildSkillProfile(stats(250, 1000, 0.5), [...validPlayers, impossible], day);
    expect(profile.kind).toBe("ready");
    if (profile.kind === "ready") expect(profile.skills.flick).toEqual({ label: "Below today's median", rank: 4 / 6 });

    const notEnough = buildSkillProfile(stats(250, 1000, 0.5), [...validPlayers.slice(0, 4), impossible], day);
    expect(notEnough.kind).toBe("ready");
    if (notEnough.kind === "ready") expect(notEnough.skills.flick).toBeNull();

    for (const reaction of [-1, 1201, Infinity, NaN]) {
      const invalid = buildSkillProfile(stats(reaction, 1000, 0.5), validPlayers, day);
      expect(invalid.kind).toBe("ready");
      if (invalid.kind === "ready") expect(invalid.skills.flick).toBeNull();
    }
    for (const reaction of [0, 1200]) {
      const valid = buildSkillProfile(stats(reaction, 1000, 0.5), validPlayers, day);
      expect(valid.kind).toBe("ready");
      if (valid.kind === "ready") expect(valid.skills.flick).not.toBeNull();
    }
  });

  it("does not invent round data for old, malformed or no-hit entries", () => {
    const store = new MemoryStore();
    const old = entry();
    const malformed = { ...entry(), skillStats: { flickReactionMs: -1, trackOnTargetMs: 30000, decideAccuracy: 5 } };
    store.setItem(STORE_KEY, JSON.stringify([old, malformed, ...Array(3).fill(entry(stats(null, 0, 0)))]));
    const lb = new Leaderboard(store);
    expect(lb.all()).toHaveLength(5);
    const profile = buildSkillProfile(stats(null, 1000, 0.8), lb.all(), day);
    expect(profile.kind).toBe("ready");
    if (profile.kind !== "ready") return;
    expect(profile.skills).toEqual({ flick: null, track: null, decide: null });
    expect(profile.strongest).toEqual([]);
    const newStats = stats(250, 5000, 0.75);
    lb.add({ ...entry(newStats), initials: "NEW" });
    expect(lb.all().find((e) => e.initials === "NEW")?.skillStats).toEqual(newStats);
    expect(lb.all()).toContainEqual(old);
  });

  it("uses flick-only reactions and decide-only click accuracy", () => {
    const session = new Session(7);
    const step = (ms: number) => { for (let i = 0; i < ms; i += 10) session.update(10); };
    expect(skillStatsFromResult(session.result())).toEqual(stats(null, 0, 0));
    step(DURATION.countdown + DURATION["intro-flick"] + 400);
    const target = session.targets[0];
    session.pointerDown(target.x, target.y);
    session.pointerUp();
    const flickReactionMs = session.result().reactionMedianMs;
    step(DURATION.flick + DURATION["intro-track"] + DURATION.track + DURATION["intro-decide"]);
    session.pointerDown(-500, -500);
    expect(skillStatsFromResult(session.result())).toEqual(stats(flickReactionMs, 0, 0));
  });

  it("counts only decision-round threat hits over decision clicks", () => {
    const session = new Session(7);
    const step = (ms: number) => { for (let i = 0; i < ms; i += 10) session.update(10); };
    step(DURATION.countdown + DURATION["intro-flick"] + DURATION.flick + DURATION["intro-track"] + DURATION.track + DURATION["intro-decide"]);
    let threat = session.targets.find((target) => target.kind === "threat");
    for (let i = 0; i < 2000 && !threat; i++) {
      session.update(10);
      threat = session.targets.find((target) => target.kind === "threat");
    }
    expect(threat).toBeDefined();
    if (!threat) return;
    session.pointerDown(threat.x, threat.y);
    session.pointerUp();
    session.pointerDown(-500, -500);
    expect(skillStatsFromResult(session.result()).decideAccuracy).toBe(0.5);
  });

  it("compares available skills independently when only some historical stats are valid", () => {
    const players = Array.from({ length: 5 }, (_, i) => entry(stats(i ? 500 : null, 1000, 0.5)));
    const profile = buildSkillProfile(stats(100, 2000, 0.5), players, day);
    expect(profile.kind).toBe("ready");
    if (profile.kind !== "ready") return;
    expect(profile.skills.flick).toBeNull();
    expect(profile.skills.track?.label).toBe("Top 25%");
    expect(profile.skills.decide?.label).toBe("At today's median");
    expect(profile.strongest).toEqual(["track"]);
  });
});