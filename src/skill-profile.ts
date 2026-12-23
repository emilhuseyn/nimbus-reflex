import type { Entry } from "./leaderboard";
import { DURATION, FLICK_MAX_LIFE_MS, type Result } from "./session";

export interface SkillStats {
  flickReactionMs: number | null;
  trackOnTargetMs: number;
  decideAccuracy: number;
}

export type Skill = "flick" | "track" | "decide";
type Label = "Top 10%" | "Top 25%" | "Above today's median" | "At today's median" | "Below today's median";
interface Comparison { label: Label; rank: number }
export type SkillProfile =
  | { kind: "insufficient" }
  | { kind: "ready"; skills: Record<Skill, Comparison | null>; strongest: Skill[] };

export function skillStatsFromResult(result: Result): SkillStats {
  return {
    flickReactionMs: result.flick.reactionMedianMs,
    trackOnTargetMs: result.track.onTargetMs,
    decideAccuracy: result.decide.accuracy,
  };
}

export function buildSkillProfile(current: SkillStats, entries: readonly Entry[], day: string): SkillProfile {
  const today = entries.filter((entry) => entry.day === day);
  if (today.length < 5) return { kind: "insufficient" };

  const compare = (key: keyof SkillStats, max: number, lowerIsBetter = false): Comparison | null => {
    const valid = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= max;
    const value = current[key];
    if (!valid(value)) return null;
    const values = today.map((entry) => entry.skillStats?.[key]).filter(valid).sort((a, b) => a - b);
    if (values.length < 5) return null;
    // Include all ties in the rank, so tied players never receive a flattering arbitrary rank.
    const rank = (1 + values.filter((other) => lowerIsBetter ? other <= value : other >= value).length) / (values.length + 1);
    const middle = Math.floor(values.length / 2);
    const median = values.length % 2 ? values[middle] : (values[middle - 1] + values[middle]) / 2;
    const better = lowerIsBetter ? value < median : value > median;
    const label: Label = rank <= 0.1 ? "Top 10%" : rank <= 0.25 ? "Top 25%" : value === median ? "At today's median" : better ? "Above today's median" : "Below today's median";
    return { label, rank };
  };

  const skills = {
    flick: compare("flickReactionMs", FLICK_MAX_LIFE_MS, true),
    track: compare("trackOnTargetMs", DURATION.track + 100),
    decide: compare("decideAccuracy", 1),
  };
  const names: Skill[] = ["flick", "track", "decide"];
  const best = Math.min(...names.map((name) => skills[name]?.rank ?? Infinity));
  const strongest = Number.isFinite(best) ? names.filter((name) => skills[name]?.rank === best) : [];
  return { kind: "ready", skills, strongest };
}