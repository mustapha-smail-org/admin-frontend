import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildGaConfig } from "@/lib/ga";

const SA = JSON.stringify({ client_email: "sa@proj.iam.gserviceaccount.com", private_key: "-----BEGIN PRIVATE KEY-----\nx\n-----END PRIVATE KEY-----\n" });

describe("buildGaConfig", () => {
  it("parses the property id and inline service-account JSON", () => {
    const cfg = buildGaConfig({ GA_PROPERTY_ID: "123456789", GA_SA_CREDENTIALS: SA } as unknown as NodeJS.ProcessEnv);
    expect(cfg.propertyId).toBe("123456789");
    expect(cfg.clientEmail).toBe("sa@proj.iam.gserviceaccount.com");
    expect(cfg.privateKey).toContain("BEGIN PRIVATE KEY");
  });

  it("throws when the property id is missing", () => {
    expect(() => buildGaConfig({ GA_SA_CREDENTIALS: SA } as unknown as NodeJS.ProcessEnv)).toThrow(/GA_PROPERTY_ID/);
  });

  it("throws when credentials are absent", () => {
    expect(() => buildGaConfig({ GA_PROPERTY_ID: "1" } as unknown as NodeJS.ProcessEnv)).toThrow(/service account/);
  });

  it("throws on malformed JSON", () => {
    expect(() => buildGaConfig({ GA_PROPERTY_ID: "1", GA_SA_CREDENTIALS: "{not json" } as unknown as NodeJS.ProcessEnv)).toThrow(/valid JSON/);
  });

  it("throws when the JSON lacks client_email / private_key", () => {
    expect(() => buildGaConfig({ GA_PROPERTY_ID: "1", GA_SA_CREDENTIALS: "{}" } as unknown as NodeJS.ProcessEnv)).toThrow(/missing client_email/);
  });
});

const row = (dims: string[], ...metrics: number[]) => ({ dimensionValues: dims.map((value) => ({ value })), metricValues: metrics.map((value) => ({ value: String(value) })) });

async function load(getAccessToken: () => Promise<{ token?: string | null }>) {
  vi.resetModules();
  vi.doMock("google-auth-library", () => ({ JWT: class { getAccessToken = getAccessToken; } }));
  vi.stubEnv("GA_PROPERTY_ID", "42");
  vi.stubEnv("GA_SA_CREDENTIALS", SA);
  return import("@/lib/ga");
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.doUnmock("google-auth-library");
});

const WEEK = { from: "2026-12-18", to: "2026-12-24" };

describe("getGaSummary", () => {
  beforeEach(() => { vi.useFakeTimers({ now: new Date("2026-12-24T10:45:00Z") }); });
  afterEach(() => { vi.useRealTimers(); });

  it("mapsTotalsBreakdownsAndFillsEmptyDays", async () => {
    const ga = await load(async () => ({ token: "tok" }));
    const fetchMock = vi.fn(async () => Response.json({ reports: [
      { rows: [row(["date_range_1"], 5, 6, 7, 50), row(["date_range_0"], 10, 20, 30, 100)] },
      { rows: [row(["20261219", "date_range_0"], 3), row(["20261212", "date_range_1"], 2)] },
      { rows: [row(["google"], 12)] },
      { rows: [row(["/events"], 40)] },
      { rows: [row(["mobile"], 15)] },
    ] }));
    vi.stubGlobal("fetch", fetchMock);
    const { value } = await ga.getGaSummary(WEEK);
    expect(value).toMatchObject({
      users: 10, sessions: 20, views: 30, engagementSec: 10,
      prev: { users: 5, sessions: 6, views: 7 },
      sources: [{ key: "google", sessions: 12 }],
      pages: [{ key: "/events", views: 40 }],
      devices: [{ key: "mobile", sessions: 15 }],
    });
    expect(value.series).toHaveLength(7);
    expect(value.series[0]).toEqual({ at: "2026-12-18", value: 0, prev: 0 });
    expect(value.series[1]).toEqual({ at: "2026-12-19", value: 3, prev: 2 });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain("properties/42:batchRunReports");
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer tok");
    const [totals] = JSON.parse(String(init.body)).requests;
    expect(totals.dateRanges).toEqual([{ startDate: "2026-12-18", endDate: "2026-12-24" }, { startDate: "2026-12-11", endDate: "2026-12-17" }]);
    expect(totals.dimensionFilter).toBeUndefined();
  });

  it("todayIsHourlyAndComparedAtTheSameHour", async () => {
    const ga = await load(async () => ({ token: "tok" }));
    const fetchMock = vi.fn(async () => Response.json({ reports: [{}, { rows: [row(["2026122409", "date_range_0"], 4), row(["2026122309", "date_range_1"], 6), row(["2026122320", "date_range_1"], 9)] }] }));
    vi.stubGlobal("fetch", fetchMock);
    const { value } = await ga.getGaSummary({ from: "2026-12-24", to: "2026-12-24" });
    expect(value.series).toHaveLength(12); // 0 h to 11 h, Paris
    expect(value.series[9]).toEqual({ at: "2026-12-24T09", value: 4, prev: 6 });
    const [totals, series] = JSON.parse(String((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body)).requests;
    expect(totals.dimensionFilter.filter.inListFilter.values.at(-1)).toBe("11");
    expect(series.dimensions).toEqual([{ name: "dateHour" }]);
  });

  it("missingReportsBecomeZeros", async () => {
    const ga = await load(async () => ({ token: "tok" }));
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({})));
    const { value } = await ga.getGaSummary(WEEK);
    expect(value).toMatchObject({ users: 0, sessions: 0, views: 0, engagementSec: 0, prev: { users: 0, sessions: 0, views: 0 }, sources: [], pages: [], devices: [] });
  });

  it("saysWhyItFailed", async () => {
    let ga = await load(async () => ({ token: null }));
    await expect(ga.getGaSummary(WEEK)).rejects.toMatchObject({ reason: "auth" });
    ga = await load(async () => ({ token: "tok" }));
    vi.stubGlobal("fetch", vi.fn(async () => new Response("no", { status: 403 })));
    await expect(ga.getGaSummary(WEEK)).rejects.toMatchObject({ message: "GA Data API 403", reason: "denied" });
  });
});

describe("gaDay", () => {
  it("reads today's totals and the top source", async () => {
    const ga = await load(async () => ({ token: "tok" }));
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ reports: [{ rows: [row([], 8, 21)] }, { rows: [row(["bing"], 3)] }] })));
    expect(await ga.gaDay("today")).toEqual({ users: 8, views: 21, topSource: "bing" });
  });

  it("empty reports give zeros and no source", async () => {
    const ga = await load(async () => ({ token: "tok" }));
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({})));
    expect(await ga.gaDay("yesterday")).toEqual({ users: 0, views: 0, topSource: undefined });
  });

  it("throws on API error", async () => {
    const ga = await load(async () => ({ token: "tok" }));
    vi.stubGlobal("fetch", vi.fn(async () => new Response("x", { status: 500 })));
    await expect(ga.gaDay("today")).rejects.toThrow("GA Data API 500");
  });
});
