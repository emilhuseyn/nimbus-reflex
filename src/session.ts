// One player's run: countdown, three 20-second rounds, result. No DOM here, so it runs headless in tests.

import { mulberry32, type Rng } from "./rng";
import { SCORE, flickHitPoints, median, threatHitPoints, tierFor, trackPoints } from "./scoring";

export const W = 1600;
export const H = 900;
export const HUD_H = 120;

export type Phase =
  | "countdown"
  | "intro-flick"
  | "flick"
  | "intro-track"
  | "track"
  | "intro-decide"
  | "decide"
  | "done";

const ORDER: readonly Phase[] = ["countdown", "intro-flick", "flick", "intro-track", "track", "intro-decide", "decide", "done"];

export const DURATION: Readonly<Record<Phase, number>> = {
  countdown: 3000,
  "intro-flick": 1600,
  flick: 20000,
  "intro-track": 1600,
  track: 20000,
  "intro-decide": 1600,
  decide: 20000,
  done: Number.POSITIVE_INFINITY,
};

export const RUN_MS = ORDER.filter((p) => p !== "done").reduce((a, p) => a + DURATION[p], 0);

export type TargetKind = "flick" | "threat" | "ally";

export interface Target {
  id: number;
  kind: TargetKind;
  x: number;
  y: number;
  r: number;
  born: number;
  life: number;
}

export type FxEvent =
  | { type: "hit"; x: number; y: number; points: number }
  | { type: "miss"; x: number; y: number; points: number }
  | { type: "ally"; x: number; y: number; points: number }
  | { type: "expire"; x: number; y: number; points: number; kind: TargetKind }
  | { type: "phase"; phase: Phase };

export interface Result {
  score: number;
  tier: string;
  reactionMedianMs: number;
  accuracy: number;
  flick: { hits: number; misses: number; expired: number; points: number; reactionMedianMs: number | null };
  track: { onTargetMs: number; ratio: number; points: number };
  decide: { threatHits: number; allyHits: number; threatMissed: number; allyIgnored: number; points: number; accuracy: number };
}

export const FLICK_R = 44;
export const FLICK_MAX_LIFE_MS = 1200;
export const TRACK_R = 58;
export const DECIDE_R = 48;
const MAX_DECIDE_TARGETS = 2;

export class Session {
  phase: Phase = "countdown";
  phaseTime = 0;
  time = 0;
  targets: Target[] = [];
  events: FxEvent[] = [];
  pointer = { x: W / 2, y: H / 2, down: false };
  readonly seed: number;

  private rng: Rng;
  private nextId = 1;
  private spawnIn = 0;
  private lastSpawn = { x: W / 2, y: H / 2 };
  private base = 0;
  private trackParams: number[] = [];

  private flick = { hits: 0, misses: 0, expired: 0, points: 0, reactions: [] as number[] };
  private track = { onTargetMs: 0 };
  private decide = { threatHits: 0, allyHits: 0, threatMissed: 0, allyIgnored: 0, misses: 0, points: 0, reactions: [] as number[] };
  private clicks = 0;
  private clickHits = 0;

  constructor(seed: number) {
    this.seed = seed >>> 0;
    this.rng = mulberry32(this.seed);
    const r = this.rng;
    // Track path: two coupled sine terms per axis, seeded per day.
    this.trackParams = [0.9 + r() * 0.4, 1.6 + r() * 0.6, r() * Math.PI * 2, r() * Math.PI * 2, r() * Math.PI * 2, r() * Math.PI * 2];
  }

  get score(): number {
    return this.base + trackPoints(this.track.onTargetMs);
  }

  get done(): boolean {
    return this.phase === "done";
  }

  timeLeft(): number {
    return Math.max(0, DURATION[this.phase] - this.phaseTime);
  }

  update(dtMs: number): void {
    if (this.phase === "done") return;
    const dt = Math.max(0, Math.min(dtMs, 100));
    this.time += dt;
    this.phaseTime += dt;

    if (this.phase === "track" && this.pointer.down) {
      const p = this.trackPosition();
      if (Math.hypot(this.pointer.x - p.x, this.pointer.y - p.y) <= TRACK_R) this.track.onTargetMs += dt;
    }

    if (this.phase === "flick" || this.phase === "decide") {
      this.expireTargets();
      this.spawnIn -= dt;
      if (this.spawnIn <= 0) this.spawn();
    }

    if (this.phaseTime >= DURATION[this.phase]) this.advance();
  }

  pointerMove(x: number, y: number): void {
    this.pointer.x = x;
    this.pointer.y = y;
  }

  pointerUp(): void {
    this.pointer.down = false;
  }

  pointerDown(x: number, y: number): void {
    this.pointerMove(x, y);
    this.pointer.down = true;
    if (this.phase !== "flick" && this.phase !== "decide") return;

    this.clicks++;
    const hit = this.hitTest(x, y);
    if (this.phase === "flick") {
      if (hit) {
        const reaction = this.time - hit.born;
        const pts = flickHitPoints(reaction);
        this.flick.hits++;
        this.flick.points += pts;
        this.flick.reactions.push(reaction);
        this.base += pts;
        this.clickHits++;
        this.removeTarget(hit);
        this.spawnIn = 150;
        this.events.push({ type: "hit", x: hit.x, y: hit.y, points: pts });
      } else {
        this.flick.misses++;
        this.flick.points += SCORE.flickMiss;
        this.base += SCORE.flickMiss;
        this.events.push({ type: "miss", x, y, points: SCORE.flickMiss });
      }
      return;
    }

    if (!hit) {
      this.decide.misses++;
      this.decide.points += SCORE.decideMiss;
      this.base += SCORE.decideMiss;
      this.events.push({ type: "miss", x, y, points: SCORE.decideMiss });
      return;
    }
    this.removeTarget(hit);
    if (hit.kind === "threat") {
      const reaction = this.time - hit.born;
      const pts = threatHitPoints(reaction);
      this.decide.threatHits++;
      this.decide.points += pts;
      this.decide.reactions.push(reaction);
      this.base += pts;
      this.clickHits++;
      this.events.push({ type: "hit", x: hit.x, y: hit.y, points: pts });
    } else {
      this.decide.allyHits++;
      this.decide.points += SCORE.allyHit;
      this.base += SCORE.allyHit;
      this.events.push({ type: "ally", x: hit.x, y: hit.y, points: SCORE.allyHit });
    }
  }

  trackPosition(): { x: number; y: number } {
    const [w1, w2, p1, p2, p3, p4] = this.trackParams;
    const t = this.phase === "track" ? this.phaseTime / 1000 : 0;
    const ramp = t * (1 + t / 40);
    const a = w1 * ramp;
    const b = w2 * ramp;
    const cy = HUD_H + (H - HUD_H) / 2;
    return {
      x: W / 2 + 400 * Math.sin(a + p1) + 150 * Math.sin(b + p2),
      y: cy + 230 * Math.sin(0.8 * b + p3) + 80 * Math.sin(1.7 * a + p4),
    };
  }

  result(): Result {
    const reactions = [...this.flick.reactions, ...this.decide.reactions];
    const trackPts = trackPoints(this.track.onTargetMs);
    return {
      score: this.score,
      tier: tierFor(this.score).name,
      reactionMedianMs: median(reactions),
      accuracy: this.clicks === 0 ? 0 : this.clickHits / this.clicks,
      flick: { hits: this.flick.hits, misses: this.flick.misses, expired: this.flick.expired, points: this.flick.points, reactionMedianMs: this.flick.reactions.length ? median(this.flick.reactions) : null },
      track: { onTargetMs: Math.round(this.track.onTargetMs), ratio: this.track.onTargetMs / DURATION.track, points: trackPts },
      decide: {
        threatHits: this.decide.threatHits,
        allyHits: this.decide.allyHits,
        threatMissed: this.decide.threatMissed,
        allyIgnored: this.decide.allyIgnored,
        points: this.decide.points,
        accuracy: this.decide.threatHits / (this.decide.threatHits + this.decide.allyHits + this.decide.misses || 1),
      },
    };
  }

  private advance(): void {
    const i = ORDER.indexOf(this.phase);
    this.phase = ORDER[i + 1];
    this.phaseTime = 0;
    this.targets = [];
    this.spawnIn = 300;
    this.pointer.down = false;
    this.events.push({ type: "phase", phase: this.phase });
  }

  private hitTest(x: number, y: number): Target | undefined {
    let best: Target | undefined;
    let bestD = Infinity;
    for (const t of this.targets) {
      const d = Math.hypot(x - t.x, y - t.y);
      if (d <= t.r && d < bestD) {
        best = t;
        bestD = d;
      }
    }
    return best;
  }

  private removeTarget(t: Target): void {
    const i = this.targets.indexOf(t);
    if (i >= 0) this.targets.splice(i, 1);
  }

  private expireTargets(): void {
    for (let i = this.targets.length - 1; i >= 0; i--) {
      const t = this.targets[i];
      if (this.time - t.born < t.life) continue;
      this.targets.splice(i, 1);
      let pts = 0;
      if (t.kind === "flick") {
        this.flick.expired++;
        this.spawnIn = Math.min(this.spawnIn, 150);
      } else if (t.kind === "threat") {
        this.decide.threatMissed++;
        pts = SCORE.threatMissed;
      } else {
        this.decide.allyIgnored++;
        pts = SCORE.allyIgnored;
      }
      this.decide.points += t.kind === "flick" ? 0 : pts;
      this.base += pts;
      this.events.push({ type: "expire", x: t.x, y: t.y, points: pts, kind: t.kind });
    }
  }

  private spawn(): void {
    const progress = this.phaseTime / DURATION[this.phase];
    if (this.phase === "flick") {
      if (this.targets.length > 0) {
        this.spawnIn = 50;
        return;
      }
      const p = this.pickPoint(FLICK_R, 260);
      this.targets.push({ id: this.nextId++, kind: "flick", x: p.x, y: p.y, r: FLICK_R, born: this.time, life: FLICK_MAX_LIFE_MS - 350 * progress });
      this.spawnIn = Number.POSITIVE_INFINITY;
      return;
    }
    if (this.targets.length >= MAX_DECIDE_TARGETS) {
      this.spawnIn = 100;
      return;
    }
    const kind: TargetKind = this.rng() < 0.6 ? "threat" : "ally";
    const p = this.pickPoint(DECIDE_R, 180);
    this.targets.push({ id: this.nextId++, kind, x: p.x, y: p.y, r: DECIDE_R, born: this.time, life: 1100 - 250 * progress });
    this.spawnIn = 520 + this.rng() * 260 - 160 * progress;
  }

  private pickPoint(r: number, minGap: number): { x: number; y: number } {
    const margin = r + 50;
    let p = { x: W / 2, y: H / 2 };
    for (let tries = 0; tries < 12; tries++) {
      p = {
        x: margin + this.rng() * (W - 2 * margin),
        y: HUD_H + margin + this.rng() * (H - HUD_H - 2 * margin),
      };
      const farFromLast = Math.hypot(p.x - this.lastSpawn.x, p.y - this.lastSpawn.y) >= minGap;
      const clear = this.targets.every((t) => Math.hypot(p.x - t.x, p.y - t.y) >= t.r + r + 30);
      if (farFromLast && clear) break;
    }
    this.lastSpawn = p;
    return p;
  }
}
