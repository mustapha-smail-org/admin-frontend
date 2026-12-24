import { describe, expect, it } from "vitest";
import { addDays, dayCount, detailOf, paris, parseRange, presetFor, presets, previous, published, rangeError, rangeQuery, shift, spanText, toPoints, zoomOut } from "@/lib/range";

const T = "2026-12-24"; // a Thursday
const preset = (k: string) => { const { from, to } = presets(T).find((p) => p.key === k)!; return [from, to]; };

describe("range", () => {
  it("usesParisDays", () => {
    expect(paris(new Date("2026-12-23T23:30:00Z"))).toEqual({ date: T, hour: 0, weekday: 4 });
    expect(paris(new Date("2026-07-01T21:59:00Z"))).toMatchObject({ date: "2026-07-01", hour: 23 });
  });

  it("presetsCoverDaysDurationsAndCalendar", () => {
    expect(preset("yesterday")).toEqual(["2026-12-23", "2026-12-23"]);
    expect(preset("7")).toEqual(["2026-12-18", T]);
    expect(preset("week")).toEqual(["2026-12-21", T]);
    expect(preset("lastweek")).toEqual(["2026-12-14", "2026-12-20"]);
    expect(preset("lastmonth")).toEqual(["2026-11-01", "2026-11-30"]);
    expect(preset("year")).toEqual(["2026-01-01", T]);
    for (const p of presets(T)) expect(rangeError(p, T)).toBeUndefined();
  });

  it("refusesBadRangesAndFallsBackTo28Days", () => {
    for (const q of [{}, { p: "x" }, { from: "2026-02-30", to: T }, { from: T, to: "2026-12-01" }, { from: T, to: "2027-01-01" }, { from: "2025-01-01", to: T }, { from: ["a"], to: T }]) {
      expect(dayCount(parseRange(q, T))).toBe(28);
    }
    expect(parseRange({ from: "2026-12-01", to: "2026-12-05" }, T)).toEqual({ from: "2026-12-01", to: "2026-12-05" });
    expect(rangeError({ from: "2010-01-01", to: "2010-01-02" }, T)).toMatch(/3 ans/);
  });

  it("queryRoundTrips", () => {
    const custom = { from: "2026-12-01", to: "2026-12-05" };
    expect(rangeQuery(custom, T)).toBe("from=2026-12-01&to=2026-12-05");
    expect(rangeQuery(parseRange({ p: "90" }, T), T)).toBe("p=90");
    expect(presetFor(custom, T)).toBeUndefined();
  });

  it("shiftMovesByLengthOrWholeMonthAndStopsToday", () => {
    expect(shift({ from: "2026-12-10", to: "2026-12-12" }, -1, T)).toEqual({ from: "2026-12-07", to: "2026-12-09" });
    expect(shift({ from: "2026-03-01", to: "2026-03-31" }, -1, T)).toEqual({ from: "2026-02-01", to: "2026-02-28" });
    expect(shift({ from: "2026-11-01", to: "2026-11-30" }, 1, T)).toEqual({ from: "2026-12-01", to: T });
    expect(shift({ from: "2026-12-20", to: "2026-12-22" }, 1, T)).toEqual({ from: "2026-12-22", to: T });
  });

  it("zoomOutDoublesAndCaps", () => {
    expect(zoomOut({ from: "2026-12-10", to: "2026-12-11" }, T)).toEqual({ from: "2026-12-09", to: "2026-12-12" });
    expect(zoomOut({ from: T, to: T }, T)).toEqual({ from: "2026-12-22", to: T });
    expect(dayCount(zoomOut({ from: "2026-01-01", to: T }, T))).toBe(366);
  });

  it("previousAndPublishedWindows", () => {
    expect(previous({ from: "2026-12-18", to: T })).toEqual({ from: "2026-12-11", to: "2026-12-17" });
    expect(published({ from: "2026-12-18", to: T }, T)).toEqual({ from: "2026-12-18", to: "2026-12-22" });
    expect(published({ from: "2026-12-23", to: T }, T)).toBeUndefined();
  });

  it("detailFollowsTheLength", () => {
    expect([1, 2, 3, 92, 93].map((n) => detailOf({ from: addDays(T, 1 - n), to: T }))).toEqual(["hour", "hour", "day", "day", "week"]);
  });

  it("weeksAverageTheirDays", () => {
    const days = Array.from({ length: 9 }, (_, i) => ({ at: addDays("2026-12-01", i), value: i < 7 ? 10 : 20, prev: 5 }));
    const p = toPoints(days, "week");
    expect(p.map((x) => [x.from, x.to, x.value, x.prev])).toEqual([["2026-12-01", "2026-12-07", 10, 5], ["2026-12-08", "2026-12-09", 20, 5]]);
    expect(toPoints([{ at: "2026-12-24T09", value: 3 }], "hour")[0]).toMatchObject({ from: T, tick: "9 h", prev: undefined });
    expect(spanText({ from: "2025-12-30", to: "2026-01-02" })).toMatch(/2025.*2026/);
  });
});
