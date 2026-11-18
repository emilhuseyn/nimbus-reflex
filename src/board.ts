// Second-monitor leaderboard. Reads the same localStorage as the game; redraws on BroadcastChannel and storage events.

import "./board.css";
import { CHANNEL, Leaderboard, browserStore, type Entry } from "./leaderboard";
import { dayKey } from "./rng";
import { tierFor } from "./scoring";

const root = document.getElementById("board") as HTMLElement;
const board = new Leaderboard(browserStore());
let status: "idle" | "playing" = "idle";
let lastAt = "";

function esc(s: string): string {
  return s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] as string);
}

function rows(list: Entry[], highlight: string): string {
  if (list.length === 0) return '<li class="empty">No runs yet</li>';
  return list
    .map(
      (e, i) =>
        `<li class="${e.at === highlight ? "new" : ""}"><span class="rank">${i + 1}</span><span class="who">${esc(e.initials)}</span><span class="tier">${tierFor(e.score).name}</span><span class="score">${e.score}</span></li>`,
    )
    .join("");
}

function render(): void {
  const today = dayKey(new Date());
  const all = board.all();
  const newest = all.reduce<Entry | null>((a, e) => (!a || e.at > a.at ? e : a), null);
  if (newest) lastAt = newest.at;
  root.innerHTML = `
    <header><h1>NIMBUS REFLEX</h1><p class="status ${status}">${status === "playing" ? "Run in progress" : "Next player: step up"}</p></header>
    <section class="today"><h2>Today</h2><ol>${rows(board.top(today, 10), lastAt)}</ol></section>
    <section class="alltime"><h2>All time</h2><ol>${rows(board.top(null, 5), lastAt)}</ol>
      <p class="hint">Runs today: ${all.filter((e) => e.day === today).length}</p></section>`;
}

if ("BroadcastChannel" in window) {
  new BroadcastChannel(CHANNEL).onmessage = (m) => {
    if (m.data?.type === "status") status = m.data.state === "playing" ? "playing" : "idle";
    render();
  };
}
window.addEventListener("storage", render);

// Staff shortcuts: Ctrl+Shift+E exports the board as JSON, Ctrl+Shift+X clears today after a confirm.
window.addEventListener("keydown", (e) => {
  if (!e.ctrlKey || !e.shiftKey) return;
  if (e.key === "E") {
    const url = URL.createObjectURL(new Blob([board.exportJson()], { type: "application/json" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `nimbus-reflex-${dayKey(new Date())}.json` });
    a.click();
    URL.revokeObjectURL(url);
  } else if (e.key === "X" && window.confirm("Clear today's board?")) {
    board.clearDay(dayKey(new Date()));
    render();
  }
});

render();
setInterval(render, 30000);
