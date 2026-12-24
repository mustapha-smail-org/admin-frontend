import { worst, type ChecksSettings, type Level } from "@/lib/check-defs";
import { judgeAll, type Readings } from "@/lib/checks";

export type Tick = { at: number; readings: Readings };
export type Slot = { at: number; level: Level | "none"; bad: string[] };

const SLOT_MS = 15 * 60_000;
export const SLOTS = 96; // 24 h of 15-min checks

// shortcut: kept in memory, so a restart empties it; move to a table if it must survive deploys.
// On globalThis because instrumentation and route handlers load separate module copies.
const store = globalThis as { __checkTicks?: Tick[] };

export function recordTick(readings: Readings, at = Date.now()): void {
  const ticks = (store.__checkTicks ??= []);
  ticks.push({ at, readings });
  while (ticks.length && ticks[0].at < at - SLOTS * SLOT_MS) ticks.shift();
}

export const ticks = (): Tick[] => store.__checkTicks ?? [];

// The checker's last readings, unless it stopped running.
export function latestTick(now = Date.now()): Tick | undefined {
  const last = ticks().at(-1);
  return last && now - last.at < 2 * SLOT_MS ? last : undefined;
}

// One slot per 15 min over the last 24 h, oldest first, judged with today's thresholds; the worst tick wins.
export function slots(settings: ChecksSettings, list: Tick[] = ticks(), now = Date.now()): Slot[] {
  const start = now - SLOTS * SLOT_MS;
  const out: Slot[] = Array.from({ length: SLOTS }, (_, i) => ({ at: start + (i + 1) * SLOT_MS, level: "none", bad: [] }));
  for (const t of list) {
    const i = Math.floor((t.at - start) / SLOT_MS) - (t.at === now ? 1 : 0);
    if (i < 0 || i >= SLOTS) continue;
    const results = judgeAll(t.readings, settings), prev = out[i].level;
    const level = worst(results.map((r) => r.level));
    if (prev === "none" || worst([prev, level]) === level) {
      out[i] = { at: out[i].at, level, bad: results.filter((r) => r.level === "crit" || r.level === "warn").map((r) => r.label) };
    }
  }
  return out;
}
