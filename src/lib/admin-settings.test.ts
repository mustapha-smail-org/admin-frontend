import { describe, expect, it } from "vitest";
import { DEFAULT_NOTIF, inQuiet, readChecks, readNotif, ruleText } from "@/lib/admin-settings";
import { alertCount, checkDef, DEFAULT_CHECKS, judge, levelOf, presetOf, type ChecksSettings, type Reading } from "@/lib/check-defs";

const api = checkDef("publicApi")!, server = checkDef("server")!;
const reading = (success: number, response = 0.5): Reading => ({ values: { success, response } });
const with_ = (s: Partial<ChecksSettings>): ChecksSettings => ({ ...DEFAULT_CHECKS, ...s });

describe("levels", () => {
  it("apiAbove95IsNormalAndBelow90IsCritical", () => {
    expect(judge(api, reading(95), DEFAULT_CHECKS)).toMatchObject({ level: "ok", bad: [] });
    expect(judge(api, reading(94.9), DEFAULT_CHECKS)).toMatchObject({ level: "warn", bad: ["Requêtes réussies : 94,9 %"] });
    expect(judge(api, reading(89), DEFAULT_CHECKS).level).toBe("crit");
    expect(judge(api, reading(99, 5), DEFAULT_CHECKS).level).toBe("crit");
  });

  it("lowAndHighMetricsUseTheRightSide", () => {
    const [disk, memory] = server.metrics;
    expect(levelOf(disk, [85, 95], 85)).toBe("warn");
    expect(levelOf(memory, [10, 5], 10)).toBe("ok");
    expect(levelOf(memory, [10, 5], 4)).toBe("crit");
  });

  it("failUnknownAndOffWinOverValues", () => {
    expect(judge(api, { values: {}, fail: "HTTP 503" }, DEFAULT_CHECKS)).toMatchObject({ level: "crit", value: "HTTP 503" });
    expect(judge(api, { values: {}, unknown: "indisponible" }, DEFAULT_CHECKS).level).toBe("unknown");
    expect(judge(api, reading(10), with_({ off: ["publicApi"] })).level).toBe("off");
  });

  it("presetIsRecognisedOrCustom", () => {
    expect(presetOf(api, DEFAULT_CHECKS)).toBe("Équilibré");
    expect(presetOf(api, with_({ limits: { publicApi: { success: [99, 97], response: [1, 3] } } }))).toBe("Strict");
    expect(presetOf(api, with_({ limits: { publicApi: { success: [98, 90] } } }))).toBeUndefined();
  });

  it("alertCountNeedsConsecutiveFailures", () => {
    const list = [100, 80, 100, 80, 80, 80, 100, 80, 80].map((v) => reading(v));
    expect(alertCount(api, list, DEFAULT_CHECKS)).toBe(2);
    expect(alertCount(api, list, with_({ confirm: 1 }))).toBe(3);
    expect(alertCount(api, list, with_({ confirm: 3 }))).toBe(1);
  });
});

describe("saved settings", () => {
  it("missingOrBrokenJsonGivesDefaults", () => {
    for (const raw of [undefined, "", "{", "null", "[]", "{}"]) {
      expect(readChecks(raw)).toEqual(DEFAULT_CHECKS);
      expect(readNotif(raw)).toEqual(DEFAULT_NOTIF);
    }
  });

  it("badPartsFallBackWithoutLosingTheRest", () => {
    const s = readChecks('{"confirm":9,"off":["server"],"limits":{"publicApi":{"success":[90,95],"response":[3,6]},"nope":{"x":[1,2]}}}');
    expect(s).toEqual({ confirm: 2, off: ["server"], limits: { publicApi: { response: [3, 6] } } });
    const n = readNotif({ ...DEFAULT_NOTIF, reminder: 7, quiet: { ...DEFAULT_NOTIF.quiet, on: true, from: 99 } });
    expect(n.reminder).toBe(24);
    expect(n.quiet).toMatchObject({ on: true, from: 22 });
  });

  it("strictWriteRefusesInvalidDocuments", () => {
    expect(readChecks(DEFAULT_CHECKS, true)).toEqual(DEFAULT_CHECKS);
    expect(readNotif(DEFAULT_NOTIF, true)).toEqual(DEFAULT_NOTIF);
    const bad: unknown[] = [
      {}, { ...DEFAULT_CHECKS, confirm: 0 }, { ...DEFAULT_CHECKS, off: ["x"] },
      { ...DEFAULT_CHECKS, limits: { publicApi: { success: [90, 95] } } }, { ...DEFAULT_CHECKS, limits: { __proto__x: { a: [1, 2] } } },
    ];
    for (const b of bad) expect(() => readChecks(b, true)).toThrow(/invalid/);
    const dest = DEFAULT_NOTIF.destinations[0], rule = { id: "r1", metric: "live", op: "below", value: 1000, on: true };
    const badNotif: unknown[] = [
      { ...DEFAULT_NOTIF, destinations: [{ ...dest, chat: "@group" }] },
      { ...DEFAULT_NOTIF, destinations: Array.from({ length: 11 }, () => dest) },
      { ...DEFAULT_NOTIF, rules: [{ ...rule, op: "drop" }] }, // no baseline for this metric
      { ...DEFAULT_NOTIF, rules: [{ ...rule, value: -1 }] },
      { ...DEFAULT_NOTIF, rules: [{ ...rule, metric: "constructor" }] },
    ];
    for (const b of badNotif) expect(() => readNotif(b, true)).toThrow(/invalid/);
    expect(readNotif({ ...DEFAULT_NOTIF, rules: [rule] }, true).rules).toEqual([rule]);
  });

  it("ruleReadsAsASentence", () => {
    expect(ruleText({ id: "a", metric: "visitors", op: "drop", value: 40, on: true })).toBe("Visiteurs par jour baisse de plus de 40 %");
  });
});

describe("inQuiet", () => {
  const q = { ...DEFAULT_NOTIF.quiet, on: true };
  it("coversTheNightAcrossMidnight", () => {
    expect([21, 22, 23, 0, 7, 8].map((h) => inQuiet(q, h, 3))).toEqual([false, true, true, true, true, false]);
    expect(inQuiet({ ...q, on: false }, 23, 3)).toBe(false);
    expect(inQuiet({ ...q, from: 12, to: 14 }, 13, 3)).toBe(true);
    expect(inQuiet({ ...q, from: 8, to: 8 }, 8, 3)).toBe(false);
  });
  it("aNightBelongsToTheDayItStarts", () => {
    const week = { ...q, days: "week" as const }, weekend = { ...q, days: "weekend" as const };
    expect(inQuiet(week, 23, 5)).toBe(true); // Friday evening
    expect(inQuiet(week, 3, 6)).toBe(true); // still Friday's night
    expect(inQuiet(week, 23, 6)).toBe(false);
    expect(inQuiet(weekend, 3, 1)).toBe(true); // Sunday's night
    expect(inQuiet(weekend, 23, 1)).toBe(false);
  });
});
