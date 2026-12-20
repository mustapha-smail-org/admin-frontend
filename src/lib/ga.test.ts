import { afterEach, describe, expect, it, vi } from "vitest";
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

describe("getGaSummary", () => {
  it("maps date_range_0/1 totals and the breakdown reports", async () => {
    const ga = await load(async () => ({ token: "tok" }));
    const fetchMock = vi.fn(async () => Response.json({ reports: [
      { rows: [row(["date_range_1"], 5, 6, 7, 1, 50), row(["date_range_0"], 10, 20, 30, 4, 100)] },
      { rows: [row(["20261219"], 3, 9)] },
      { rows: [row(["google"], 12)] },
      { rows: [row(["/events"], 40)] },
      { rows: [row(["mobile"], 15)] },
    ] }));
    vi.stubGlobal("fetch", fetchMock);
    const { value } = await ga.getGaSummary(7);
    expect(value).toMatchObject({
      users: 10, sessions: 20, views: 30, newUsers: 4, engagementSec: 10,
      prev: { users: 5, sessions: 6, views: 7 },
      days: [{ date: "20261219", users: 3, views: 9 }],
      sources: [{ key: "google", sessions: 12 }],
      pages: [{ key: "/events", views: 40 }],
      devices: [{ key: "mobile", sessions: 15 }],
    });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain("properties/42:batchRunReports");
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer tok");
  });

  it("missing rows and reports become zeros and empty lists", async () => {
    const ga = await load(async () => ({ token: "tok" }));
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({})));
    const { value } = await ga.getGaSummary(28);
    expect(value).toMatchObject({ users: 0, sessions: 0, views: 0, newUsers: 0, engagementSec: 0, prev: { users: 0, sessions: 0, views: 0 }, days: [], sources: [], pages: [], devices: [] });
  });

  it("throws when auth returns no token or the API errors", async () => {
    let ga = await load(async () => ({ token: null }));
    await expect(ga.getGaSummary(90)).rejects.toThrow(/no access token/);
    ga = await load(async () => ({ token: "tok" }));
    vi.stubGlobal("fetch", vi.fn(async () => new Response("no", { status: 403 })));
    await expect(ga.getGaSummary(90)).rejects.toThrow("GA Data API 403");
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
