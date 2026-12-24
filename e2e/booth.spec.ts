// Full booth loop in a real browser: title -> 3 rounds -> score -> initials -> saved -> title,
// twice in a row, with the board page open in a second tab and updating live.
import { expect, test } from "@playwright/test";

declare global {
  interface Window {
    __nimbus: {
      screen: string;
      session: null | {
        phase: string;
        time: number;
        score: number;
        targets: { id: number; kind: string; x: number; y: number; born: number }[];
        pointer: { down: boolean };
        done: boolean;
        update(dt: number): void;
        pointerDown(x: number, y: number): void;
        pointerUp(): void;
        trackPosition(): { x: number; y: number };
      };
      click(x: number, y: number): void;
      press(x: number, y: number): void;
      move(x: number, y: number): void;
    };
  }
}

async function playOnce(page: import("@playwright/test").Page): Promise<void> {
  await page.evaluate(() => window.__nimbus.click(800, 470));
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const N = window.__nimbus;
        const seen = new Set<number>();
        const iv = setInterval(() => {
          const s = N.session;
          if (N.screen !== "run" || !s) {
            clearInterval(iv);
            resolve();
            return;
          }
          if (s.phase === "flick" || s.phase === "decide") {
            for (const t of s.targets) {
              if (seen.has(t.id)) continue;
              if (t.kind === "ally") {
                seen.add(t.id);
                continue;
              }
              if (s.time - t.born > 280) {
                seen.add(t.id);
                N.click(t.x, t.y);
              }
            }
          } else if (s.phase === "track") {
            const p = s.trackPosition();
            N.move(p.x, p.y);
            if (!s.pointer.down) N.press(p.x, p.y);
          }
        }, 30);
      }),
  );
}

test("two players back to back, board updates live", async ({ page, context }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto("/");
  const boardPage = await context.newPage();
  await boardPage.goto("/board.html");
  await expect(boardPage.locator("h1")).toHaveText("NIMBUS REFLEX");

  for (const who of ["EMI", "ZZZ"]) {
    await playOnce(page);
    await expect.poll(() => page.evaluate(() => window.__nimbus.screen)).toBe("results");
    await page.screenshot({ path: `e2e/shots/results-${who}.png` });
    for (const ch of who) await page.keyboard.press(ch);
    await page.evaluate(() => window.__nimbus.click(800, 760)); // SAVE
    await expect.poll(() => page.evaluate(() => window.__nimbus.screen)).toBe("saved");
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("nimbus-reflex.v1.entries") ?? "[]"));
    const player = saved.find((entry: { initials: string }) => entry.initials === who);
    expect(player.skillStats.flickReactionMs).toBeGreaterThanOrEqual(0);
    expect(player.skillStats.trackOnTargetMs).toBeGreaterThan(0);
    expect(player.skillStats.decideAccuracy).toBeGreaterThan(0);
    await expect(boardPage.locator(".today li").first()).toBeVisible();
    await expect(boardPage.locator(".today")).toContainText(who);
    await page.waitForTimeout(900); // the saved screen ignores clicks for 800 ms so a double click cannot skip it
    await page.evaluate(() => window.__nimbus.click(800, 640));
    await expect.poll(() => page.evaluate(() => window.__nimbus.screen)).toBe("attract");
    await expect.poll(() => page.evaluate(() => window.__nimbus.session)).toBeNull();
  }
  await page.screenshot({ path: "e2e/shots/attract-after-two.png" });
  await boardPage.screenshot({ path: "e2e/shots/board.png" });
  expect(await boardPage.locator(".today li").count()).toBe(2);
  expect(errors).toEqual([]);
});

test("populated skill profile is drawn beside the unchanged initials controls", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => {
    const now = new Date();
    const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    const entries = Array.from({ length: 5 }, (_, i) => ({
      initials: "BOT", score: 100 + i, day, at: now.toISOString(), reactionMs: 300, accuracy: 1,
      skillStats: { flickReactionMs: 500 + i * 100, trackOnTargetMs: 1000 + i * 1000, decideAccuracy: 0.1 * i },
    }));
    localStorage.setItem("nimbus-reflex.v1.entries", JSON.stringify(entries));
    const original = CanvasRenderingContext2D.prototype.fillText;
    const drawn = new Set<string>();
    Object.assign(window, { drawn });
    CanvasRenderingContext2D.prototype.fillText = function (text, x, y, maxWidth) {
      drawn.add(text);
      if (maxWidth === undefined) original.call(this, text, x, y);
      else original.call(this, text, x, y, maxWidth);
    };
    window.__nimbus.click(800, 470);
    const session = window.__nimbus.session!;
    while (!session.done) {
      session.update(100);
      if (session.phase === "flick" || session.phase === "decide") {
        const target = session.targets.find((t) => t.kind !== "ally");
        if (target) {
          session.pointerDown(target.x, target.y);
          session.pointerUp();
        }
      } else if (session.phase === "track") {
        const p = session.trackPosition();
        session.pointerDown(p.x, p.y);
      }
    }
  });
  await expect.poll(() => page.evaluate(() => window.__nimbus.screen)).toBe("results");
  await expect.poll(() => page.evaluate(() => [...(window as unknown as { drawn: Set<string> }).drawn])).toEqual(expect.arrayContaining([
    "FLICK · median reaction", "TRACK · time on target", "DECIDE · click accuracy", "Top 25%", "Strongest: FLICK / TRACK / DECIDE", "Enter your initials", "SAVE",
  ]));
  await page.screenshot({ path: "test-results/skill-profile.png" });
});

// README screenshot: six players saved earlier today and a run played at human speed (270-410 ms reactions,
// some misses, an imperfect track), so the skill profile looks like a real booth visitor's.
test("skill profile after a human-paced run against today's players", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => {
    const now = new Date();
    const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    const rows: [string, number, number, number, number][] = [
      ["AKI", 5120, 410, 11800, 0.78], ["BEX", 4380, 470, 9600, 0.7], ["JUN", 6650, 360, 13900, 0.86],
      ["MOR", 3910, 520, 8700, 0.64], ["RAY", 5870, 395, 12600, 0.81], ["TIA", 7240, 345, 14800, 0.9],
    ];
    const entries = rows.map(([initials, score, flick, track, decide], i) => ({
      initials, score, day, at: new Date(now.getTime() - (6 - i) * 600000).toISOString(),
      reactionMs: flick, accuracy: decide,
      skillStats: { flickReactionMs: flick, trackOnTargetMs: track, decideAccuracy: decide },
    }));
    localStorage.setItem("nimbus-reflex.v1.entries", JSON.stringify(entries));
  });
  await page.reload();
  await page.evaluate(() => {
    let seed = 7;
    const rand = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    const delay = new Map<number, number>();
    window.__nimbus.click(800, 470);
    const session = window.__nimbus.session!;
    while (!session.done) {
      session.update(20);
      if (session.phase === "flick" || session.phase === "decide") {
        for (const target of [...session.targets]) {
          if (!delay.has(target.id)) delay.set(target.id, 270 + rand() * 140);
          if (session.time - target.born < delay.get(target.id)!) continue;
          delay.set(target.id, Number.POSITIVE_INFINITY);
          if (target.kind === "ally" && rand() > 0.15) continue;
          const off = rand() < 0.1 ? 80 : 0;
          session.pointerDown(target.x + off, target.y);
          session.pointerUp();
          break;
        }
      } else if (session.phase === "track") {
        const p = session.trackPosition();
        const drift = session.time / 1000;
        session.pointerDown(p.x + Math.sin(drift * 1.7) * 75, p.y + Math.cos(drift * 1.1) * 35);
      } else if (session.pointer.down) {
        session.pointerUp();
      }
    }
  });
  await expect.poll(() => page.evaluate(() => window.__nimbus.screen)).toBe("results");
  await page.evaluate(() => window.__nimbus.move(1480, 860));
  await page.waitForTimeout(600);
  await page.screenshot({ path: "e2e/shots/skill-profile.png" });
});
