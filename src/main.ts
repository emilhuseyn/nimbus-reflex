/// <reference types="vite/client" />
import "./style.css";
import { CHANNEL, Leaderboard, browserStore, cleanInitials } from "./leaderboard";
import { COLORS, button, drawCrosshair, drawHud, drawPopups, drawSky, drawTarget, drawTrack, text, type Popup } from "./render";
import { dayKey, daySeed } from "./rng";
import { tierFor } from "./scoring";
import { H, Session, W, type Result } from "./session";
import { buildSkillProfile, skillStatsFromResult, type SkillProfile } from "./skill-profile";

// Booth timing: a player who walks away never blocks the next one.
const ABANDON_MS = 10000; // no input during a round
const RESULT_IDLE_MS = 25000; // initials screen left alone: saved as "---"
const SAVED_MS = 6000; // "saved" screen, then back to the title

type Screen = "attract" | "run" | "results" | "saved";

const canvas = document.getElementById("game") as HTMLCanvasElement;
const ctx = canvas.getContext("2d") as CanvasRenderingContext2D;
const board = new Leaderboard(browserStore());
const channel = "BroadcastChannel" in window ? new BroadcastChannel(CHANNEL) : null;

let screen: Screen = "attract";
let session: Session | null = null;
let result: Result | null = null;
let profile: SkillProfile | null = null;
let profileDay = "";
let rank = 0;
let screenSince = performance.now();
let lastInput = performance.now();
let popups: Popup[] = [];
let initials = ["A", "A", "A"];
let kbSlot = 0;
let pointer = { x: W / 2, y: H / 2, down: false };
let muted = false;
let audio: AudioContext | null = null;

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
const SLOT_X = [W / 2 - 130, W / 2, W / 2 + 130];
const SLOT_Y = 560;
const OK_BTN = { x: W / 2, y: 760, w: 260, h: 74 };
const PLAY_BTN = { x: W / 2, y: 470, w: 380, h: 96 };

// ---------- layout ----------
let scale = 1;
let offX = 0;
let offY = 0;
function resize(): void {
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
  scale = Math.min(canvas.width / W, canvas.height / H);
  offX = (canvas.width - W * scale) / 2;
  offY = (canvas.height - H * scale) / 2;
}
window.addEventListener("resize", resize);
resize();

function toLogical(e: PointerEvent): { x: number; y: number } {
  const dpr = window.devicePixelRatio || 1;
  return { x: (e.clientX * dpr - offX) / scale, y: (e.clientY * dpr - offY) / scale };
}

// ---------- screens ----------
function go(next: Screen): void {
  screen = next;
  screenSince = performance.now();
  lastInput = screenSince;
  if (next === "attract") {
    session = null;
    result = null;
    profile = null;
    popups = [];
    channel?.postMessage({ type: "status", state: "idle" });
  }
}

function startRun(): void {
  session = new Session(daySeed(dayKey(new Date())));
  initials = ["A", "A", "A"];
  kbSlot = 0;
  popups = [];
  go("run");
  channel?.postMessage({ type: "status", state: "playing" });
  blip(660, 0.05);
}

function finishRun(): void {
  result = session ? session.result() : null;
  refreshProfile();
  go("results");
}

function refreshProfile(): void {
  profileDay = dayKey(new Date());
  profile = result ? buildSkillProfile(skillStatsFromResult(result), board.all(), profileDay) : null;
}

function saveResult(raw: string): void {
  if (!result) return go("attract");
  const now = new Date();
  rank = board.add({
    initials: cleanInitials(raw),
    score: result.score,
    day: dayKey(now),
    at: now.toISOString(),
    reactionMs: result.reactionMedianMs,
    accuracy: Math.round(result.accuracy * 1000) / 1000,
    skillStats: skillStatsFromResult(result),
  });
  channel?.postMessage({ type: "board" });
  go("saved");
}

// ---------- input ----------
canvas.addEventListener("pointermove", (e) => {
  const p = toLogical(e);
  pointer.x = p.x;
  pointer.y = p.y;
  session?.pointerMove(p.x, p.y);
  lastInput = performance.now();
});

canvas.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  canvas.setPointerCapture(e.pointerId);
  const p = toLogical(e);
  pointer = { x: p.x, y: p.y, down: true };
  lastInput = performance.now();
  unlockAudio();
  if (screen === "attract") {
    if (inBtn(p, PLAY_BTN)) startRun();
  } else if (screen === "run" && session) {
    session.pointerDown(p.x, p.y);
  } else if (screen === "results") {
    clickInitials(p);
  } else if (screen === "saved") {
    if (performance.now() - screenSince > 800) go("attract");
  }
});

window.addEventListener("pointerup", () => {
  pointer.down = false;
  session?.pointerUp();
});

window.addEventListener("keydown", (e) => {
  lastInput = performance.now();
  if (e.key === "m" || e.key === "M") muted = !muted;
  if (screen === "attract" && (e.key === " " || e.key === "Enter")) startRun();
  else if (screen === "results") {
    if (/^[a-z0-9]$/i.test(e.key)) {
      initials[kbSlot] = e.key.toUpperCase();
      kbSlot = Math.min(2, kbSlot + 1);
    } else if (e.key === "Backspace") {
      kbSlot = Math.max(0, kbSlot - 1);
    } else if (e.key === "Enter") saveResult(initials.join(""));
  } else if (screen === "saved" && e.key === "Enter") go("attract");
});

document.addEventListener("contextmenu", (e) => e.preventDefault());

function inBtn(p: { x: number; y: number }, b: { x: number; y: number; w: number; h: number }): boolean {
  return Math.abs(p.x - b.x) <= b.w / 2 && Math.abs(p.y - b.y) <= b.h / 2;
}

function clickInitials(p: { x: number; y: number }): void {
  if (inBtn(p, OK_BTN)) return saveResult(initials.join(""));
  SLOT_X.forEach((x, i) => {
    if (Math.abs(p.x - x) > 55) return;
    const cur = LETTERS.indexOf(initials[i]);
    if (Math.abs(p.y - (SLOT_Y - 95)) < 45) initials[i] = LETTERS[(cur + 1) % LETTERS.length];
    if (Math.abs(p.y - (SLOT_Y + 95)) < 45) initials[i] = LETTERS[(cur - 1 + LETTERS.length) % LETTERS.length];
    blip(520, 0.03);
  });
}

// ---------- audio ----------
function unlockAudio(): void {
  if (audio || !("AudioContext" in window)) return;
  audio = new AudioContext();
}

function blip(freq: number, dur: number): void {
  if (!audio || muted) return;
  const o = audio.createOscillator();
  const g = audio.createGain();
  o.frequency.value = freq;
  g.gain.value = 0.06;
  g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + dur);
  o.connect(g).connect(audio.destination);
  o.start();
  o.stop(audio.currentTime + dur);
}

// ---------- frame ----------
let last = performance.now();
function frame(now: number): void {
  const dt = Math.min(100, now - last);
  last = now;
  tick(now, dt);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = "#050d1c";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(scale, 0, 0, scale, offX, offY);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, W, H);
  ctx.clip();
  drawSky(ctx, dt);
  if (screen === "attract") drawAttract(now);
  else if (screen === "run" && session) drawRun(session, now, dt);
  else if (screen === "results" && result) drawResults(result);
  else if (screen === "saved") drawSaved();
  drawCrosshair(ctx, pointer.x, pointer.y, pointer.down);
  ctx.restore();
  requestAnimationFrame(frame);
}

function tick(now: number, dt: number): void {
  if (screen === "run" && session) {
    session.update(dt);
    for (const ev of session.events) {
      if (ev.type === "hit") {
        popups.push({ x: ev.x, y: ev.y, text: `+${ev.points}`, color: COLORS.good, age: 0 });
        blip(880, 0.06);
      } else if (ev.type === "miss" || ev.type === "ally") {
        popups.push({ x: ev.x, y: ev.y, text: `${ev.points}`, color: COLORS.bad, age: 0 });
        blip(180, 0.08);
      } else if (ev.type === "expire" && ev.points !== 0) {
        popups.push({ x: ev.x, y: ev.y, text: ev.points > 0 ? `+${ev.points}` : `${ev.points}`, color: ev.points > 0 ? COLORS.good : COLORS.threat, age: 0 });
      }
    }
    session.events.length = 0;
    const inRound = session.phase === "flick" || session.phase === "track" || session.phase === "decide";
    if (inRound && now - lastInput > ABANDON_MS) return go("attract");
    if (session.done) finishRun();
  } else if (screen === "results") {
    if (dayKey(new Date()) !== profileDay) refreshProfile();
    if (now - screenSince > RESULT_IDLE_MS && now - lastInput > RESULT_IDLE_MS) saveResult("---");
  } else if (screen === "saved" && now - screenSince > SAVED_MS) {
    go("attract");
  }
}

function drawAttract(now: number): void {
  text(ctx, "NIMBUS REFLEX", W / 2, 170, 96, COLORS.ink, "center", 900);
  text(ctx, "60-second aim and decision drill", W / 2, 250, 34, COLORS.muted, "center", 600);
  const hot = inBtn(pointer, PLAY_BTN) || Math.floor(now / 700) % 2 === 0;
  button(ctx, "CLICK TO PLAY", PLAY_BTN.x, PLAY_BTN.y, PLAY_BTN.w, PLAY_BTN.h, hot);
  text(ctx, "Flick to targets  -  Hold on the mover  -  Hit orange, spare blue", W / 2, 580, 26, COLORS.ink, "center", 600);
  const top = board.top(dayKey(new Date()), 5);
  text(ctx, "TODAY'S TOP 5", W / 2, 660, 24, COLORS.accent, "center", 800);
  if (top.length === 0) text(ctx, "Be the first on the board", W / 2, 705, 24, COLORS.muted, "center", 600);
  top.forEach((e, i) => text(ctx, `${i + 1}.  ${e.initials}   ${e.score}`, W / 2, 705 + i * 36, 26, COLORS.ink, "center", 700));
}

const INTRO: Record<string, [string, string]> = {
  countdown: ["", ""],
  "intro-flick": ["ROUND 1: FLICK", "Click each target as fast as you can. Misses cost points."],
  "intro-track": ["ROUND 2: TRACK", "Hold the mouse button and stay on the moving target."],
  "intro-decide": ["ROUND 3: DECIDE", "Click the orange threats. Leave the blue allies alone."],
};

function drawRun(s: Session, now: number, dt: number): void {
  if (s.phase === "countdown") {
    text(ctx, `${Math.ceil(s.timeLeft() / 1000)}`, W / 2, H / 2, 220, COLORS.ink, "center", 900);
    text(ctx, "Get ready", W / 2, H / 2 + 150, 34, COLORS.muted, "center", 600);
    return;
  }
  const intro = INTRO[s.phase];
  if (intro) {
    text(ctx, intro[0], W / 2, H / 2 - 40, 84, COLORS.accent, "center", 900);
    text(ctx, intro[1], W / 2, H / 2 + 50, 32, COLORS.ink, "center", 600);
    return;
  }
  drawHud(ctx, s);
  if (s.phase === "track") drawTrack(ctx, s, now);
  for (const t of s.targets) drawTarget(ctx, t, s.time);
  drawPopups(ctx, popups, dt);
}

function drawResults(r: Result): void {
  text(ctx, "RUN COMPLETE", W / 2, 90, 40, COLORS.muted, "center", 800);
  text(ctx, `${r.score}`, W / 2, 175, 120, COLORS.ink, "center", 900);
  text(ctx, tierFor(r.score).name.toUpperCase(), W / 2, 262, 40, COLORS.accent, "center", 800);
  const acc = Math.round(r.accuracy * 100);
  const line = `Reaction ${r.reactionMedianMs} ms   -   Accuracy ${acc}%   -   On target ${Math.round(r.track.ratio * 100)}%   -   Threats ${r.decide.threatHits}, allies hit ${r.decide.allyHits}`;
  text(ctx, line, W / 2, 325, 24, COLORS.ink, "center", 600);
  drawSkillProfile();
  text(ctx, "Enter your initials", W / 2, 395, 30, COLORS.muted, "center", 700);
  SLOT_X.forEach((x, i) => {
    text(ctx, "▲", x, SLOT_Y - 95, 40, COLORS.accent);
    text(ctx, initials[i], x, SLOT_Y, 96, COLORS.ink, "center", 900);
    text(ctx, "▼", x, SLOT_Y + 95, 40, COLORS.accent);
  });
  button(ctx, "SAVE", OK_BTN.x, OK_BTN.y, OK_BTN.w, OK_BTN.h, inBtn(pointer, OK_BTN));
}

function drawSkillProfile(): void {
  if (!profile) return;
  ctx.fillStyle = "rgba(5,14,30,0.65)";
  ctx.fillRect(45, 415, 515, 300);
  text(ctx, "YOUR SKILLS TODAY", 70, 446, 25, COLORS.accent, "left", 800);
  if (profile.kind === "insufficient") {
    text(ctx, "Not enough players yet today", 70, 500, 25, COLORS.ink, "left", 600);
    return;
  }
  const rows = [
    ["FLICK · median reaction", profile.skills.flick, result?.flick.reactionMedianMs === null ? "No flick hits" : "Not enough data yet"],
    ["TRACK · time on target", profile.skills.track, "Not enough data yet"],
    ["DECIDE · click accuracy", profile.skills.decide, "Not enough data yet"],
  ] as const;
  rows.forEach(([label, comparison, fallback], i) => {
    text(ctx, label, 70, 485 + i * 58, 22, COLORS.muted, "left", 700);
    text(ctx, comparison?.label ?? fallback, 70, 511 + i * 58, 25, COLORS.ink, "left", 700);
  });
  const strongest = profile.strongest.map((name) => name.toUpperCase()).join(" / ");
  text(ctx, strongest ? `Strongest: ${strongest}` : "Strongest: not enough data yet", 70, 690, 23, COLORS.accent, "left", 700);
}

function drawSaved(): void {
  text(ctx, "SAVED", W / 2, 300, 96, COLORS.good, "center", 900);
  text(ctx, rank > 0 ? `#${rank} today` : "Thanks for playing", W / 2, 410, 54, COLORS.ink, "center", 800);
  text(ctx, "Check the board. Next player, step up!", W / 2, 500, 32, COLORS.muted, "center", 600);
  text(ctx, "Click to continue", W / 2, 640, 26, COLORS.accent, "center", 700);
}

// Dev-only hook for browser checks (stripped from the production build).
if (import.meta.env.DEV) {
  const dpr = () => window.devicePixelRatio || 1;
  const fire = (type: string, x: number, y: number) =>
    canvas.dispatchEvent(new PointerEvent(type, { clientX: (x * scale + offX) / dpr(), clientY: (y * scale + offY) / dpr(), pointerId: 1, bubbles: true }));
  Object.assign(window, {
    __nimbus: {
      get screen() { return screen; },
      get session() { return session; },
      click: (x: number, y: number) => { fire("pointerdown", x, y); window.dispatchEvent(new PointerEvent("pointerup")); },
      press: (x: number, y: number) => fire("pointerdown", x, y),
      move: (x: number, y: number) => fire("pointermove", x, y),
    },
  });
}

go("attract");
requestAnimationFrame(frame);
