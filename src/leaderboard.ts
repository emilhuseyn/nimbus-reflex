// Local leaderboard: lives in the booth machine's localStorage, no network needed.
// The game window and the board window share it, and a BroadcastChannel tells the board to redraw at once.

import type { SkillStats } from "./skill-profile";

export interface Entry {
  initials: string;
  score: number;
  day: string;
  at: string;
  reactionMs: number;
  accuracy: number;
  skillStats?: SkillStats;
}

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const STORE_KEY = "nimbus-reflex.v1.entries";
export const CHANNEL = "nimbus-reflex";
export const MAX_ENTRIES = 1000;

export function cleanInitials(raw: string): string {
  const s = raw.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 3);
  return s.padEnd(3, "-");
}

export class Leaderboard {
  constructor(private store: KeyValueStore) {}

  all(): Entry[] {
    try {
      const raw = this.store.getItem(STORE_KEY);
      if (!raw) return [];
      const data = JSON.parse(raw);
      return Array.isArray(data) ? data.filter(isEntry) : [];
    } catch {
      return [];
    }
  }

  // Returns the 1-based rank of the new entry for its day.
  add(entry: Entry): number {
    const e = { ...entry, initials: cleanInitials(entry.initials), score: Math.round(entry.score) };
    const list = [...this.all(), e];
    // Keep every entry of today and the best of older days, newest wins ties.
    list.sort(byScore);
    const keep = list.filter((x) => x.day === e.day).concat(list.filter((x) => x.day !== e.day)).slice(0, MAX_ENTRIES);
    this.save(keep);
    return this.top(e.day, MAX_ENTRIES).findIndex((x) => x.at === e.at && x.initials === e.initials) + 1;
  }

  top(day: string | null, n: number): Entry[] {
    return this.all()
      .filter((x) => day === null || x.day === day)
      .sort(byScore)
      .slice(0, n);
  }

  clearDay(day: string): void {
    this.save(this.all().filter((x) => x.day !== day));
  }

  exportJson(): string {
    return JSON.stringify(this.all(), null, 2);
  }

  private save(list: Entry[]): void {
    try {
      this.store.setItem(STORE_KEY, JSON.stringify(list));
    } catch {
      // Storage full or blocked: the run still finishes, it is just not kept.
    }
  }
}

function byScore(a: Entry, b: Entry): number {
  return b.score - a.score || a.at.localeCompare(b.at);
}

function isEntry(x: unknown): x is Entry {
  const e = x as Entry;
  return !!e && typeof e.initials === "string" && typeof e.score === "number" && typeof e.day === "string" && typeof e.at === "string";
}

export class MemoryStore implements KeyValueStore {
  private m = new Map<string, string>();
  getItem(k: string): string | null {
    return this.m.has(k) ? (this.m.get(k) as string) : null;
  }
  setItem(k: string, v: string): void {
    this.m.set(k, v);
  }
  removeItem(k: string): void {
    this.m.delete(k);
  }
}

export function browserStore(): KeyValueStore {
  try {
    const t = "__nimbus_probe__";
    window.localStorage.setItem(t, "1");
    window.localStorage.removeItem(t);
    return window.localStorage;
  } catch {
    return new MemoryStore();
  }
}
