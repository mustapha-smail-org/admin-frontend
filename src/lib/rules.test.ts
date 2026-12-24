import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Rule } from "@/lib/admin-settings";

const ga = vi.fn(), gsc = vi.fn();
vi.mock("@/lib/ga", () => ({ getGaSummary: ga }));
vi.mock("@/lib/gsc", () => ({ getGscSummary: gsc, endedPagesWithImpressions: async () => [{ clicks: 3 }, { clicks: 4 }] }));
vi.mock("@/lib/ops", () => ({ openReportCount: async () => 5 }));
const { measure, triggered } = await import("@/lib/rules");

const rule = (op: Rule["op"], value: number): Rule => ({ id: "r", metric: "visitors", op, value, on: true });
const series = (...v: number[]) => ({ value: { series: v.map((value, i) => ({ at: String(i), value })) } });

beforeEach(() => { vi.useFakeTimers({ now: new Date("2026-12-24T10:00:00Z") }); });
afterEach(() => { vi.useRealTimers(); });

describe("custom rules", () => {
  it("comparesTheLastCompleteDayWithTheSevenBefore", async () => {
    ga.mockResolvedValue(series(10, 10, 10, 10, 10, 10, 10, 5));
    expect(await measure("visitors", {})).toEqual({ value: 5, base: 10 });
    expect(ga).toHaveBeenCalledWith({ from: "2026-12-16", to: "2026-12-23" });
    gsc.mockResolvedValue(series(1, 3));
    expect(await measure("clicks", {})).toEqual({ value: 3, base: 1 });
    expect(gsc).toHaveBeenCalledWith({ from: "2026-12-15", to: "2026-12-22" });
  });

  it("readsCountsAsTheyAre", async () => {
    expect(await measure("reports", {})).toEqual({ value: 5 });
    expect(await measure("endedClicks", {})).toEqual({ value: 7 });
    expect(await measure("live", { freshness: { values: { live: 3156 } } })).toEqual({ value: 3156 });
    expect(await measure("live", {})).toBeUndefined();
  });

  it("triggersOnThresholdsAndChanges", () => {
    expect(triggered(rule("above", 5), { value: 6 })).toBe(true);
    expect(triggered(rule("below", 5), { value: 5 })).toBe(false);
    expect(triggered(rule("drop", 40), { value: 5, base: 10 })).toBe(true);
    expect(triggered(rule("drop", 50), { value: 5, base: 10 })).toBe(false);
    expect(triggered(rule("rise", 40), { value: 15, base: 10 })).toBe(true);
    expect(triggered(rule("drop", 40), { value: 0, base: 0 })).toBe(false);
  });
});
