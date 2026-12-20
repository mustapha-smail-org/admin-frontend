import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const query = vi.fn();
vi.mock("@/lib/db", () => ({ getPool: () => ({ query }) }));
vi.mock("@/lib/ga", () => ({
  buildGaConfig: () => ({ propertyId: "1", clientEmail: "a", privateKey: "k" }),
  googleClient: () => ({ getAccessToken: async () => ({ token: "t" }) }),
}));

const { getGscSummary, endedPagesWithImpressions } = await import("@/lib/gsc");
const { refreshAllowed } = await import("@/lib/audience-cache");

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
    await getGscSummary(28);
    const calls = fetchMock.mock.calls.length;
    await getGscSummary(28);
    expect(fetchMock.mock.calls.length).toBe(calls);
    vi.advanceTimersByTime(61 * 60_000);
    await getGscSummary(28);
    expect(fetchMock.mock.calls.length).toBe(calls * 2);
  });

  it("twoConcurrentLoadsFetchOnce", async () => {
    await Promise.all([getGscSummary(7), getGscSummary(7)]);
    expect(fetchMock.mock.calls.length).toBe(3);
  });

  it("failureIsRetriedAfter60s", async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 500 });
    await expect(getGscSummary(90)).rejects.toThrow();
    const calls = fetchMock.mock.calls.length;
    await expect(getGscSummary(90)).rejects.toThrow();
    expect(fetchMock.mock.calls.length).toBe(calls);
    vi.advanceTimersByTime(61_000);
    await expect(getGscSummary(90)).rejects.toThrow();
    expect(fetchMock.mock.calls.length).toBeGreaterThan(calls);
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
    const first = await getGscSummary(28);
    expect(first.stale).toBe(false);
    refreshAllowed("gsc");
    fetchMock.mockResolvedValue({ ok: false, status: 500 });
    const again = await getGscSummary(28);
    expect(again).toEqual({ ...first, stale: true });
    expect(again.at).toBe(first.at);
  });

  it("endedPagesJoinBySlug", async () => {
    query.mockResolvedValue({ rows: [{ slug: "old one", title: "Old", end_date: new Date("2026-11-01") }] });
    const out = await endedPagesWithImpressions(28);
    expect(query.mock.calls[0][1]).toEqual([["old one", "live-one"]]);
    expect(query.mock.calls[0][0]).toContain("not live");
    expect(out).toEqual([expect.objectContaining({ slug: "old one", title: "Old", impressions: 10, clicks: 2 })]);
  });

  it("gscFailureShowsIndisponible", async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 403 });
    vi.doMock("@/lib/ga", () => ({ buildGaConfig: () => ({ propertyId: "1", clientEmail: "a", privateKey: "k" }), googleClient: () => ({ getAccessToken: async () => ({ token: "t" }) }), getGaSummary: async () => ({ at: 0, stale: false, value: { users: 5, sessions: 7, views: 9, prev: { users: 4, sessions: 7, views: 9 }, newUsers: 2, engagementSec: 65, days: [], sources: [], pages: [], devices: [] } }) }));
    vi.doMock("next/navigation", () => ({ useRouter: () => ({}), redirect: () => { throw new Error("redirect"); } }));
    vi.doMock("@/lib/guard", () => ({ isAuthenticated: async () => true }));
    vi.doMock("@/lib/checks", () => ({ withTimeout: <T,>(p: Promise<T>) => p }));
    vi.resetModules();
    vi.useRealTimers();
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { default: Page } = await import("@/app/(admin)/audience/page");
    const html = renderToStaticMarkup(await Page({ searchParams: Promise.resolve({}) }));
    expect(html).toMatch(/Search Console[^]*indisponible/);
    expect(html).toContain("Visiteurs");
    expect(html).toContain("2 jours");
  });
});
