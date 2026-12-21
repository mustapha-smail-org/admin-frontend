import type { CheckResult } from "@/lib/checks";

export type Light = "green" | "red" | "unknown";
export type Tick = { at: number; status: Light; red: string[] };
export type Slot = Light | "none";

const SLOT_MS = 15 * 60_000;
export const SLOTS = 96; // 24 h of 15-min checks

// shortcut: kept in memory, so a restart empties the strip; move to a table if it must survive deploys.
// On globalThis because instrumentation and route handlers load separate module copies.
const store = globalThis as { __checkTicks?: Tick[] };

export function recordTick(results: CheckResult[], at = Date.now()): void {
  const red = results.filter((r) => r.status === "red").map((r) => r.label);
  const status: Light = red.length ? "red" : results.some((r) => r.status === "unknown") ? "unknown" : "green";
  const ticks = (store.__checkTicks ??= []);
  ticks.push({ at, status, red });
  while (ticks.length && ticks[0].at < at - SLOTS * SLOT_MS) ticks.shift();
}

export const ticks = (): Tick[] => store.__checkTicks ?? [];

// One slot per 15 min over the last 24 h, oldest first; the worst tick wins a slot.
export function slots(list: Tick[] = ticks(), now = Date.now()): { status: Slot; red: string[]; at: number }[] {
  const start = now - SLOTS * SLOT_MS;
  const out = Array.from({ length: SLOTS }, (_, i) => ({ status: "none" as Slot, red: [] as string[], at: start + (i + 1) * SLOT_MS }));
  const rank: Record<Slot, number> = { none: 0, green: 1, unknown: 2, red: 3 };
  for (const t of list) {
    const i = Math.floor((t.at - start) / SLOT_MS);
    if (i < 0 || i >= SLOTS) continue;
    if (rank[t.status] >= rank[out[i].status]) out[i] = { status: t.status, red: t.red, at: out[i].at };
  }
  return out;
}
