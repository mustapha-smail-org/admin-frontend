import { beforeEach, describe, expect, it } from "vitest";
import { recordTick, slots, SLOTS, ticks } from "@/lib/check-history";

const MIN = 60_000;
const r = (key: string, status: "green" | "red" | "unknown") => ({ key, label: key, status, value: "" });

beforeEach(() => { (globalThis as { __checkTicks?: unknown }).__checkTicks = undefined; });

describe("check history", () => {
  it("recordsWorstStatusPerTickAndDropsOldOnes", () => {
    const now = Date.now();
    recordTick([r("a", "green"), r("b", "unknown")], now - 25 * 60 * MIN);
    recordTick([r("a", "red"), r("b", "unknown")], now);
    expect(ticks()).toEqual([{ at: now, status: "red", red: ["a"] }]);
  });

  it("bucketsTicksIn96SlotsWorstWins", () => {
    const now = 1_000_000_000_000;
    const s = slots([
      { at: now - 1 * MIN, status: "green", red: [] },
      { at: now - 2 * MIN, status: "red", red: ["Fonds de carte"] },
      { at: now - 20 * MIN, status: "unknown", red: [] },
    ], now);
    expect(s).toHaveLength(SLOTS);
    expect(s[SLOTS - 1]).toMatchObject({ status: "red", red: ["Fonds de carte"] });
    expect(s[SLOTS - 2].status).toBe("unknown");
    expect(s[0].status).toBe("none");
  });
});
