import { afterEach, describe, expect, it, vi } from "vitest";

const query = vi.fn();
vi.mock("@/lib/db", () => ({ getPool: () => ({ query }) }));

const { runAllChecks } = await import("@/lib/checks");
const { mapTilesCheck } = await import("@/lib/checks/mapTiles");
const { importCheck } = await import("@/lib/checks/import");
const { enrichmentCheck } = await import("@/lib/checks/enrichment");
const { quotaCheck } = await import("@/lib/checks/quota");
const { sitemapCheck } = await import("@/lib/checks/sitemap");
const { publicApiCheck } = await import("@/lib/checks/publicApi");

type Db = { config?: Record<string, string>; run?: object; window?: { tried: number; invalid: number } };
const HEALTH = { live_events: 120, ended_events: 0, unenriched_live: 0, live_no_coords: 0, live_no_image: 0, inverted_display_times: 0, newest_source_update: new Date() };
function db({ config = {}, run, window = { tried: 0, invalid: 0 } }: Db) {
  query.mockImplementation(async (sql: string, params: unknown[] = []) => {
    const key = params[0] as string;
    if (sql.includes("runtime_config_v")) return { rows: key in config ? [{ value: config[key] }] : [] };
    if (sql.includes("catalog_health_v")) return { rows: [HEALTH] };
    if (sql.includes("sum(")) return { rows: [window] };
    if (sql.includes("job_runs_v")) return { rows: run ? [run] : [] };
    if (sql.includes("events_v")) return { rows: [{ n: 0 }] };
    throw new Error(`unexpected sql ${sql}`);
  });
}
const freshRun = (counts: object, error: string | null = null) => ({ job: "ENRICHMENT", status: "SUCCESS", counts, error, started_at: new Date(), finished_at: new Date() });

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  query.mockReset();
});

describe("checks", () => {
  it("mapTilesRedOnWatermarkEtag", async () => {
    vi.stubEnv("CARTO_API_KEY", "k");
    const fetchMock = vi.fn(async () => new Response("png", { headers: { etag: '"wm-abc123"' } }));
    vi.stubGlobal("fetch", fetchMock);
    expect((await mapTilesCheck.run()).status).toBe("red");
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://a.basemaps.cartocdn.com/light_all/12/2074/1409.png?key=k");
    expect(new Headers(init.headers).get("referer")).toBe("https://panamespot.fr/");
    fetchMock.mockImplementation(async () => new Response("png", { headers: { etag: '"a1b2c3"' } }));
    expect((await mapTilesCheck.run()).status).toBe("green");
  });

  it("timeoutIsUnknownNotRed", async () => {
    vi.useFakeTimers();
    const pending = runAllChecks([{ key: "slow", label: "Slow", run: () => new Promise(() => {}) }]);
    await vi.advanceTimersByTimeAsync(5_000);
    const [r] = await pending;
    expect(r.status).toBe("unknown");
    expect(r.value).toBe("indisponible");
  });

  it("importRedWhenLastSuccessOlderThan26h", async () => {
    const now = Date.UTC(2026, 11, 20, 12);
    vi.useFakeTimers({ now });
    const runAt = (h: number) => query.mockResolvedValueOnce({ rows: [{ finished_at: new Date(now - h * 3_600_000), counts: { published: 3156 } }] });
    runAt(25);
    expect((await importCheck.run()).status).toBe("green");
    runAt(26);
    expect((await importCheck.run()).status).toBe("red");
    query.mockResolvedValueOnce({ rows: [] });
    expect((await importCheck.run()).status).toBe("red");
    query.mockResolvedValueOnce({ rows: [{ finished_at: new Date(now - 3_600_000), counts: { published: 0 } }] });
    expect((await importCheck.run()).status).toBe("red");
    expect(String(query.mock.calls[0][0])).toContain("admin_api.job_runs_v");
    expect(query.mock.calls[0][1]).toEqual(["INGESTION", "SUCCESS"]);
  });

  it("sitemapIgnoresRecentlyEndedEvents", async () => {
    vi.stubEnv("PUBLIC_SITE_URL", "https://panamespot.fr");
    const locs = Array.from({ length: 120 }, (_, i) => `<loc>https://panamespot.fr/events/e-${i}</loc>`).join("");
    vi.stubGlobal("fetch", vi.fn(async () => new Response(`<urlset>${locs}</urlset>`)));
    db({});
    expect((await sitemapCheck.run()).status).toBe("green");
    const sql = String(query.mock.calls.find(([q]) => String(q).includes("events_v"))?.[0]);
    expect(sql).toMatch(/coalesce\(end_date, start_date\) < now\(\) - interval '3 hours'/);
  });

  it("enrichmentInvalidNeedsFullBatch", async () => {
    db({ run: freshRun({ tried: 1, invalid: 1, calls_left_today: 300 }), window: { tried: 1, invalid: 1 } });
    expect((await enrichmentCheck.run()).status).toBe("green");
    db({ run: freshRun({ tried: 1, invalid: 1, calls_left_today: 300 }), window: { tried: 40, invalid: 10 } });
    expect((await enrichmentCheck.run()).status).toBe("red");
  });

  it("enrichmentSoftPausedIsUnknown", async () => {
    db({ config: { "enrichment.soft-paused": "true" } });
    expect(await enrichmentCheck.run()).toEqual({ status: "unknown", value: "en pause" });
  });

  it("quotaExhaustionIsQuotaRedEnrichmentUnknown", async () => {
    db({ run: freshRun({ tried: 0, invalid: 0, calls_left_today: 0 }) });
    expect(await enrichmentCheck.run()).toEqual({ status: "unknown", value: "quota épuisé" });
    expect((await quotaCheck.run()).status).toBe("red");
    db({ run: freshRun({ tried: 0, invalid: 0, calls_left_today: 250 }, "RateLimitException RESOURCE_EXHAUSTED GenerateRequestsPerDay") });
    expect((await enrichmentCheck.run()).status).toBe("unknown");
    expect((await quotaCheck.run()).status).toBe("red");
    db({ config: { "enrichment.daily-budget": "1000" }, run: freshRun({ calls_left_today: 500 }) });
    expect(await quotaCheck.run()).toMatchObject({ status: "green", value: "500/1000" });
  });

  it("slowApiProbeIsRed", async () => {
    vi.stubEnv("PUBLIC_SITE_URL", "https://panamespot.fr");
    vi.stubGlobal("fetch", vi.fn(async () => { throw new DOMException("slow", "TimeoutError"); }));
    expect(await publicApiCheck.run()).toEqual({ status: "red", value: "> 2 s" });
  });
});
