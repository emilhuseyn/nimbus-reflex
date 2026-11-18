// Canvas drawing. Everything is in a fixed 1600x900 logical space, letterboxed to the window.

import { DURATION, H, HUD_H, TRACK_R, W, type Phase, type Session, type Target } from "./session";

export const COLORS = {
  skyTop: "#0b1d3a",
  skyBottom: "#123a6b",
  ink: "#eaf4ff",
  muted: "#9fb8d6",
  accent: "#3fb6ff",
  good: "#5ef2a5",
  threat: "#ff8a3d",
  ally: "#7aa8ff",
  bad: "#ff5d6c",
};

const FONT = '"Segoe UI", system-ui, -apple-system, sans-serif';

interface Cloud {
  x: number;
  y: number;
  s: number;
  v: number;
}

const clouds: Cloud[] = Array.from({ length: 9 }, (_, i) => ({
  x: (i * 211) % W,
  y: 140 + ((i * 97) % 700),
  s: 0.6 + ((i * 37) % 10) / 10,
  v: 6 + ((i * 13) % 9),
}));

export interface Popup {
  x: number;
  y: number;
  text: string;
  color: string;
  age: number;
}

export function drawSky(ctx: CanvasRenderingContext2D, dtMs: number): void {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, COLORS.skyTop);
  g.addColorStop(1, COLORS.skyBottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "rgba(255,255,255,0.05)";
  for (const c of clouds) {
    c.x += (c.v * dtMs) / 1000;
    if (c.x > W + 200) c.x = -200;
    blob(ctx, c.x, c.y, 120 * c.s);
  }
}

function blob(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r * 0.55, 0, Math.PI * 2);
  ctx.arc(x + r * 0.5, y + r * 0.1, r * 0.45, 0, Math.PI * 2);
  ctx.arc(x - r * 0.5, y + r * 0.15, r * 0.4, 0, Math.PI * 2);
  ctx.fill();
}

export function text(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, color = COLORS.ink, align: CanvasTextAlign = "center", weight = 700): void {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}

const ROUND_LABEL: Partial<Record<Phase, string>> = {
  flick: "1 / 3  FLICK",
  track: "2 / 3  TRACK",
  decide: "3 / 3  DECIDE",
};

export function drawHud(ctx: CanvasRenderingContext2D, s: Session): void {
  ctx.fillStyle = "rgba(5,14,30,0.55)";
  ctx.fillRect(0, 0, W, HUD_H);
  text(ctx, ROUND_LABEL[s.phase] ?? "", 40, 48, 30, COLORS.accent, "left");
  text(ctx, `${Math.round(s.score)}`, W - 40, 48, 44, COLORS.ink, "right", 800);
  text(ctx, "SCORE", W - 40, 92, 16, COLORS.muted, "right", 600);
  const total = DURATION[s.phase];
  const frac = Number.isFinite(total) ? s.timeLeft() / total : 0;
  ctx.fillStyle = "rgba(255,255,255,0.12)";
  ctx.fillRect(40, 92, 520, 10);
  ctx.fillStyle = frac < 0.2 ? COLORS.threat : COLORS.accent;
  ctx.fillRect(40, 92, 520 * frac, 10);
  text(ctx, `${(s.timeLeft() / 1000).toFixed(1)}s`, 580, 97, 18, COLORS.muted, "left", 600);
}

export function drawTarget(ctx: CanvasRenderingContext2D, t: Target, now: number): void {
  const life = Math.max(0, 1 - (now - t.born) / t.life);
  if (t.kind === "flick") {
    ring(ctx, t.x, t.y, t.r, COLORS.ink, 6);
    ctx.fillStyle = COLORS.accent;
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.r * 0.35, 0, Math.PI * 2);
    ctx.fill();
    arcTimer(ctx, t.x, t.y, t.r + 10, life, COLORS.accent);
  } else if (t.kind === "threat") {
    ctx.fillStyle = COLORS.threat;
    ctx.beginPath();
    ctx.moveTo(t.x, t.y - t.r);
    ctx.lineTo(t.x + t.r, t.y);
    ctx.lineTo(t.x, t.y + t.r);
    ctx.lineTo(t.x - t.r, t.y);
    ctx.closePath();
    ctx.fill();
    text(ctx, "!", t.x, t.y + 2, 34, "#1a0d02", "center", 900);
    arcTimer(ctx, t.x, t.y, t.r + 12, life, COLORS.threat);
  } else {
    ctx.fillStyle = "rgba(122,168,255,0.25)";
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
    ctx.fill();
    ring(ctx, t.x, t.y, t.r, COLORS.ally, 6);
    ring(ctx, t.x, t.y, t.r * 0.55, COLORS.ally, 4);
    arcTimer(ctx, t.x, t.y, t.r + 12, life, COLORS.ally);
  }
}

export function drawTrack(ctx: CanvasRenderingContext2D, s: Session, now: number): void {
  const p = s.trackPosition();
  const locked = s.pointer.down && Math.hypot(s.pointer.x - p.x, s.pointer.y - p.y) <= TRACK_R;
  const pulse = 1 + 0.06 * Math.sin(now / 120);
  ctx.fillStyle = locked ? "rgba(94,242,165,0.22)" : "rgba(63,182,255,0.16)";
  ctx.beginPath();
  ctx.arc(p.x, p.y, TRACK_R * pulse, 0, Math.PI * 2);
  ctx.fill();
  ring(ctx, p.x, p.y, TRACK_R * pulse, locked ? COLORS.good : COLORS.accent, 6);
  text(ctx, locked ? "LOCKED" : "HOLD", p.x, p.y, 18, locked ? COLORS.good : COLORS.ink, "center", 800);
}

function ring(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, w: number): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
}

function arcTimer(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, frac: number, color: string): void {
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.6;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

export function drawPopups(ctx: CanvasRenderingContext2D, popups: Popup[], dtMs: number): void {
  for (let i = popups.length - 1; i >= 0; i--) {
    const p = popups[i];
    p.age += dtMs;
    if (p.age > 700) {
      popups.splice(i, 1);
      continue;
    }
    ctx.globalAlpha = 1 - p.age / 700;
    text(ctx, p.text, p.x, p.y - p.age / 12, 26, p.color, "center", 800);
  }
  ctx.globalAlpha = 1;
}

export function drawCrosshair(ctx: CanvasRenderingContext2D, x: number, y: number, down: boolean): void {
  ctx.strokeStyle = down ? COLORS.good : COLORS.ink;
  ctx.lineWidth = 3;
  const g = 6;
  const l = 16;
  ctx.beginPath();
  ctx.moveTo(x - g - l, y);
  ctx.lineTo(x - g, y);
  ctx.moveTo(x + g, y);
  ctx.lineTo(x + g + l, y);
  ctx.moveTo(x, y - g - l);
  ctx.lineTo(x, y - g);
  ctx.moveTo(x, y + g);
  ctx.lineTo(x, y + g + l);
  ctx.stroke();
  ctx.fillStyle = ctx.strokeStyle;
  ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
}

export function button(ctx: CanvasRenderingContext2D, label: string, x: number, y: number, w: number, h: number, hot: boolean): void {
  ctx.fillStyle = hot ? COLORS.accent : "rgba(63,182,255,0.18)";
  roundRect(ctx, x - w / 2, y - h / 2, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = COLORS.accent;
  ctx.lineWidth = 3;
  ctx.stroke();
  text(ctx, label, x, y + 1, 30, hot ? "#06223f" : COLORS.ink, "center", 800);
}

export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
