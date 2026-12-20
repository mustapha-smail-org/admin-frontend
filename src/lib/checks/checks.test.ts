import { afterEach, describe, expect, it, vi } from "vitest";

const query = vi.fn();
vi.mock("@/lib/db", () => ({ getPool: () => ({ query }) }));

const { runAllChecks } = await import("@/lib/checks");
const { mapTilesCheck } = await import("@/lib/checks/mapTiles");
const { importCheck } = await import("@/lib/checks/import");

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
});
