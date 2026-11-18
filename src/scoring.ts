// Scoring rules. Kept pure so tests and the soak run use the exact numbers the game uses.

export const SCORE = {
  flickHit: 100,
  flickSpeedWindowMs: 450,
  flickMiss: -25,
  trackPerMs: 0.1,
  threatHit: 150,
  threatSpeedWindowMs: 600,
  allyHit: -200,
  threatMissed: -50,
  allyIgnored: 25,
  decideMiss: -10,
} as const;

export function flickHitPoints(reactionMs: number): number {
  const bonus = Math.max(0, SCORE.flickSpeedWindowMs - reactionMs) / 2;
  return Math.round(SCORE.flickHit + bonus);
}

export function threatHitPoints(reactionMs: number): number {
  const bonus = Math.max(0, SCORE.threatSpeedWindowMs - reactionMs) / 4;
  return Math.round(SCORE.threatHit + bonus);
}

export function trackPoints(onTargetMs: number): number {
  return Math.round(onTargetMs * SCORE.trackPerMs);
}

export function median(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : Math.round((s[mid - 1] + s[mid]) / 2);
}

export interface Tier {
  name: string;
  min: number;
}

// Cloud types, low to high. Tuned on the 500 simulated players in tests/soak.test.ts
// (p10 about 4,000, p50 about 6,400, p90 about 10,600), so Nimbus is roughly the top 10%.
export const TIERS: readonly Tier[] = [
  { name: "Stratus", min: 0 },
  { name: "Cumulus", min: 4500 },
  { name: "Cirrus", min: 7000 },
  { name: "Nimbus", min: 10000 },
];

export function tierFor(score: number): Tier {
  let t = TIERS[0];
  for (const tier of TIERS) if (score >= tier.min) t = tier;
  return t;
}
