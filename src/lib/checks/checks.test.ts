import { afterEach, describe, expect, it, vi } from "vitest";

const query = vi.fn();
vi.mock("@/lib/db", () => ({ getPool: () => ({ query }) }));

const { CHECKS, judgeAll, runAllChecks } = await import("@/lib/checks");
const { CHECK_DEFS, DEFAULT_CHECKS } = await import("@/lib/check-defs");
const { mapTilesCheck } = await import("@/lib/checks/mapTiles");
const { importCheck } = await import("@/lib/checks/import");
const { enrichmentCheck, isoMinutes } = await import("@/lib/checks/enrichment");
const { quotaCheck } = await import("@/lib/checks/quota");
const { sitemapCheck } = await import("@/lib/checks/sitemap");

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
  it("mapTilesFailsOnWatermarkEtag", async () => {
    vi.stubEnv("CARTO_API_KEY", "k");
    const fetchMock = vi.fn(async () => new Response("png", { headers: { etag: '"wm-abc123"' } }));
    vi.stubGlobal("fetch", fetchMock);
    expect((await mapTilesCheck.run()).fail).toBe("clé requise");
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://a.basemaps.cartocdn.com/light_all/12/2074/1409.png?key=k");
    expect(new Headers(init.headers).get("referer")).toBe("https://panamespot.fr/");
    fetchMock.mockImplementation(async () => new Response("png", { headers: { etag: '"a1b2c3"' } }));
    expect(await mapTilesCheck.run()).toEqual({ values: {} });
    fetchMock.mockImplementation(async () => new Response("", { status: 502 }));
    expect((await mapTilesCheck.run()).fail).toBe("HTTP 502");
  });

  it("timeoutIsUnknownNotCritical", async () => {
    vi.useFakeTimers();
    const pending = runAllChecks([{ key: "slow", run: () => new Promise(() => {}) }]);
    await vi.advanceTimersByTimeAsync(12_000);
    expect(await pending).toEqual({ slow: { values: {}, unknown: "indisponible" } });
  });

  it("everyCheckHasItsDefinition", () => {
    expect(CHECKS.map((c) => c.key)).toEqual(CHECK_DEFS.map((d) => d.key));
    expect(judgeAll({ mapTiles: { values: {} } }, DEFAULT_CHECKS)).toMatchObject([{ key: "mapTiles", level: "ok", value: "OK" }]);
  });

  it("importMeasuresAgeAndFailsWhenNothingWasPublished", async () => {
    const now = Date.UTC(2026, 11, 20, 12);
    vi.useFakeTimers({ now });
    query.mockResolvedValueOnce({ rows: [{ finished_at: new Date(now - 25 * 3_600_000), counts: { published: 3156 } }] });
    expect(await importCheck.run()).toMatchObject({ values: { age: 25 }, fail: undefined });
    expect(query.mock.calls[0][1]).toEqual(["INGESTION", "SUCCESS"]);
    query.mockResolvedValueOnce({ rows: [] });
    expect((await importCheck.run()).fail).toBe("aucun import réussi");
    query.mockResolvedValueOnce({ rows: [{ finished_at: new Date(now), counts: { published: 0 } }] });
    expect((await importCheck.run()).fail).toBe("0 événement publié");
  });

  it("sitemapIgnoresRecentlyEndedEvents", async () => {
    vi.stubEnv("PUBLIC_SITE_URL", "https://panamespot.fr");
    const locs = Array.from({ length: 90 }, (_, i) => `<loc>https://panamespot.fr/events/e-${i}</loc>`).join("");
    vi.stubGlobal("fetch", vi.fn(async () => new Response(`<urlset>${locs}</urlset>`)));
    db({});
    expect((await sitemapCheck.run()).values).toEqual({ coverage: 75, ended: 0 });
    const sql = String(query.mock.calls.find(([q]) => String(q).includes("events_v"))?.[0]);
    expect(sql).toMatch(/coalesce\(end_date, start_date\) < now\(\) - interval '3 hours'/);
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 500 })));
    expect((await sitemapCheck.run()).fail).toBe("HTTP 500");
  });

  it("enrichmentInvalidNeedsFullBatch", async () => {
    db({ run: freshRun({ calls_left_today: 300 }), window: { tried: 1, invalid: 1 } });
    expect((await enrichmentCheck.run()).values).toEqual({ pending: 0, invalid: 0 });
    db({ run: freshRun({ calls_left_today: 300 }), window: { tried: 40, invalid: 10 } });
    expect((await enrichmentCheck.run()).values.invalid).toBe(25);
  });

  it("enrichmentStoppedFollowsTheConfiguredInterval", async () => {
    const run = { ...freshRun({ calls_left_today: 300 }), finished_at: new Date(Date.now() - 45 * 60_000) };
    db({ run, config: { "enrichment.interval": "PT5M" } });
    expect((await enrichmentCheck.run()).fail).toBe("arrêté depuis 45 min");
    db({ run, config: { "enrichment.interval": "PT1H" } });
    expect((await enrichmentCheck.run()).fail).toBeUndefined();
    db({});
    expect((await enrichmentCheck.run()).fail).toBe("aucun passage");
    expect(["PT5M", "PT1H30M", "P1D", "PT90S", "x", undefined].map(isoMinutes)).toEqual([5, 90, 1440, 1.5, 0, 0]);
  });

  it("enrichmentSoftPausedIsUnknown", async () => {
    db({ config: { "enrichment.soft-paused": "true" } });
    expect(await enrichmentCheck.run()).toEqual({ values: {}, unknown: "en pause" });
  });

  it("quotaExhaustionBelongsToTheQuotaCheck", async () => {
    db({ run: freshRun({ calls_left_today: 0 }) });
    expect((await enrichmentCheck.run()).unknown).toBe("quota épuisé");
    expect((await quotaCheck.run()).values.used).toBe(100);
    db({ run: freshRun({ calls_left_today: 250 }, "RateLimitException RESOURCE_EXHAUSTED GenerateRequestsPerDay") });
    expect((await quotaCheck.run()).values.used).toBe(100);
    db({ config: { "enrichment.daily-budget": "1000" }, run: freshRun({ calls_left_today: 500 }) });
    expect(await quotaCheck.run()).toEqual({ values: { used: 50 }, detail: expect.stringMatching(/^500 appels sur 1.000$/) });
    db({});
    expect((await quotaCheck.run()).unknown).toBe("indisponible");
  });
});
