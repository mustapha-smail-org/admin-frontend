import { beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_CHECKS } from "@/lib/check-defs";
import { latestTick, recordTick, slots, SLOTS, ticks } from "@/lib/check-history";

const MIN = 60_000, now = 1_000_000_000_000;
const api = (success: number) => ({ publicApi: { values: { success } } });

beforeEach(() => { (globalThis as { __checkTicks?: unknown }).__checkTicks = undefined; });

describe("check history", () => {
  it("keeps24hAndTheLatestFreshTick", () => {
    recordTick(api(100), now - 25 * 60 * MIN);
    recordTick(api(80), now);
    expect(ticks()).toHaveLength(1);
    expect(latestTick(now + 5 * MIN)?.at).toBe(now);
    expect(latestTick(now + 31 * MIN)).toBeUndefined();
  });

  it("bucketsTicksIn96SlotsWorstWinsWithCurrentThresholds", () => {
    const list = [
      { at: now, readings: api(100) },
      { at: now - 2 * MIN, readings: api(80) },
      { at: now - 20 * MIN, readings: { publicApi: { values: {}, unknown: "indisponible" } } },
    ];
    const s = slots(DEFAULT_CHECKS, list, now);
    expect(s).toHaveLength(SLOTS);
    expect(s[SLOTS - 1]).toMatchObject({ level: "crit", bad: ["API publique"] });
    expect(s[SLOTS - 2].level).toBe("unknown");
    expect(s[0].level).toBe("none");
    expect(slots({ ...DEFAULT_CHECKS, limits: { publicApi: { success: [80, 80] } } }, list, now)[SLOTS - 1].level).toBe("ok");
  });
});
