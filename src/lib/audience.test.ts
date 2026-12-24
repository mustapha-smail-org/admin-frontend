import { addDays } from "@/lib/range";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const query = vi.fn();
vi.mock("@/lib/db", () => ({ getPool: () => ({ query }) }));
vi.mock("@/lib/ga", () => ({
  buildGaConfig: () => ({ propertyId: "1", clientEmail: "a", privateKey: "k" }),
  googleClient: () => ({ getAccessToken: async () => ({ token: "t" }) }),
}));

const { getGscSummary, endedPagesWithImpressions } = await import("@/lib/gsc");
const { refreshAllowed } = await import("@/lib/audience-cache");

const ending = (n: number) => ({ from: addDays("2026-12-18", 1 - n), to: "2026-12-18" });
const D7 = ending(7), D28 = ending(28), D90 = ending(90);
const fetchMock = vi.fn();
const rows = (keys: string[]) => ({ rows: keys.map((k) => ({ keys: [k], clicks: 2, impressions: 10, ctr: 0.2, position: 5 })) });

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-20T10:00:00Z"));
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("GSC_SITE_URL", "sc-domain:panamespot.fr");
  fetchMock.mockImplementation(async (_u: string, init: { body: string }) => {
    const dim = JSON.parse(init.body).dimensions[0];
    const keys = dim === "page" ? ["https://panamespot.fr/events/old%20one", "https://panamespot.fr/events/live-one", "https://panamespot.fr/blog/x"] : ["2026-12-01"];
    return { ok: true, json: async () => rows(keys) };
  });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); fetchMock.mockReset(); query.mockReset(); });

describe("audience", () => {
  it("cachesForOneHour", async () => {
    await getGscSummary(D28);
    const calls = fetchMock.mock.calls.length;
    await getGscSummary(D28);
    expect(fetchMock.mock.calls.length).toBe(calls);
    vi.advanceTimersByTime(61 * 60_000);
    await getGscSummary(D28);
    expect(fetchMock.mock.calls.length).toBe(calls * 2);
  });

  it("twoConcurrentLoadsFetchOnce", async () => {
    await Promise.all([getGscSummary(D7), getGscSummary(D7)]);
    expect(fetchMock.mock.calls.length).toBe(3);
  });

  it("failureIsRetriedAfter60s", async () => {
    fetchMock.mockResolvedValue(new Response("", { status: 500 }));
    await expect(getGscSummary(D90)).rejects.toThrow();
    const calls = fetchMock.mock.calls.length;
    await expect(getGscSummary(D90)).rejects.toThrow();
    expect(fetchMock.mock.calls.length).toBe(calls);
    vi.advanceTimersByTime(61_000);
    await expect(getGscSummary(D90)).rejects.toThrow();
    expect(fetchMock.mock.calls.length).toBeGreaterThan(calls);
  });

  it("splitsTheTwoPeriodsAndFillsEmptyDays", async () => {
    vi.setSystemTime(new Date("2026-12-20T14:00:00Z"));
    fetchMock.mockImplementation(async () => ({ ok: true, json: async () => rows(["2026-12-05", "2026-12-12", "2026-12-18"]) }));
    const { value } = await getGscSummary(D7);
    expect(value).toMatchObject({ clicks: 4, impressions: 20, prev: { clicks: 2, impressions: 10 }, position: 5 });
    expect(value.series).toHaveLength(7);
    expect(value.series[0]).toEqual({ at: "2026-12-12", value: 2, prev: 2 });
    expect(value.series[1]).toEqual({ at: "2026-12-13", value: 0, prev: 0 });
  });

  it("keepsAtMost40Ranges", async () => {
    vi.setSystemTime(new Date("2026-12-20T18:00:00Z"));
    for (let i = 1; i <= 41; i++) await getGscSummary({ from: addDays("2026-10-01", i), to: "2026-12-18" });
    const calls = fetchMock.mock.calls.length;
    await getGscSummary({ from: addDays("2026-10-01", 41), to: "2026-12-18" });
    expect(fetchMock.mock.calls.length).toBe(calls);
    await getGscSummary({ from: addDays("2026-10-01", 1), to: "2026-12-18" });
    expect(fetchMock.mock.calls.length).toBe(calls + 3);
  });

  it("refreshThrottled5min", () => {
    expect(refreshAllowed("gsc")).toBe(true);
    expect(refreshAllowed("gsc")).toBe(false);
    expect(refreshAllowed("ga")).toBe(true);
    vi.advanceTimersByTime(5 * 60_000 + 1);
    expect(refreshAllowed("gsc")).toBe(true);
  });

  it("failedRefreshKeepsPreviousData", async () => {
    vi.setSystemTime(new Date("2027-01-01T10:00:00Z")); // clear of the throttle test's shared module state
    const first = await getGscSummary(D28);
    expect(first.stale).toBe(false);
    refreshAllowed("gsc");
    fetchMock.mockResolvedValue(new Response("", { status: 500 }));
    const again = await getGscSummary(D28);
    expect(again).toEqual({ ...first, stale: true });
    expect(again.at).toBe(first.at);
  });

  it("endedPagesJoinBySlug", async () => {
    query.mockResolvedValue({ rows: [{ slug: "old one", title: "Old", end_date: new Date("2026-11-01") }] });
    const out = await endedPagesWithImpressions(D28);
    expect(query.mock.calls[0][1]).toEqual([["old one", "live-one"]]);
    expect(query.mock.calls[0][0]).toContain("not live");
    expect(out).toEqual([expect.objectContaining({ slug: "old one", title: "Old", impressions: 10, clicks: 2 })]);
  });
});
