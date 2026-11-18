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
