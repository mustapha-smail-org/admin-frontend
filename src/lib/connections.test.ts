import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SourceError } from "@/lib/source-error";

const gaDay = vi.fn(), pingGsc = vi.fn(), tiles = vi.fn(), database = vi.fn(), config = vi.fn();
vi.mock("@/lib/ga", () => ({ gaDay, buildGaConfig: config }));
vi.mock("@/lib/gsc", () => ({ pingGsc }));
vi.mock("@/lib/checks", () => ({ withTimeout: <T,>(p: Promise<T>) => p }));
vi.mock("@/lib/checks/mapTiles", () => ({ mapTilesCheck: { run: tiles } }));
vi.mock("@/lib/checks/database", () => ({ databaseCheck: { run: database } }));
vi.mock("@/lib/checks/publicApi", () => ({ probe: async () => new Response("[]") }));
const { serviceAccount, testConnection } = await import("@/lib/connections");
const { isConnection } = await import("@/lib/connection-types");

beforeEach(() => {
  vi.stubEnv("TELEGRAM_BOT_TOKEN", "123:secret");
  vi.stubEnv("TELEGRAM_CHAT_ID", "42");
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("connections", () => {
  it("reportsWhatEachServiceAnswered", async () => {
    gaDay.mockResolvedValue({ users: 12 });
    database.mockResolvedValue({ values: {}, detail: "7 connexions sur 20" });
    tiles.mockResolvedValue({ values: {} });
    pingGsc.mockResolvedValue([]);
    expect(await testConnection("ga")).toEqual({ key: "ga", ok: true, detail: "12 visiteurs aujourd’hui" });
    expect((await testConnection("database")).detail).toBe("7 connexions sur 20");
    expect((await testConnection("carto")).ok).toBe(true);
    expect((await testConnection("gsc")).detail).toMatch(/^Chiffres jusqu’au/);
    expect((await testConnection("site")).detail).toMatch(/^Répond en 0,\d s$/);
  });

  it("saysWhyAServiceFails", async () => {
    pingGsc.mockRejectedValue(new SourceError("x", "disabled"));
    expect(await testConnection("gsc")).toEqual({ key: "gsc", ok: false, reason: "disabled", detail: "API désactivée chez Google" });
    tiles.mockResolvedValue({ values: {}, fail: "clé requise" });
    expect((await testConnection("carto")).reason).toBe("auth");
    tiles.mockResolvedValue({ values: {}, fail: "HTTP 502" });
    expect((await testConnection("carto")).reason).toBe("down");
  });

  it("telegramFailuresNeverShowTheToken", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}")));
    expect((await testConnection("telegram")).ok).toBe(true);
    for (const [status, reason] of [[401, "auth"], [400, "denied"], [502, "down"]] as const) {
      vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status })));
      expect((await testConnection("telegram")).reason).toBe(reason);
    }
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("https://api.telegram.org/bot123:secret"); }));
    expect(JSON.stringify(await testConnection("telegram"))).not.toContain("secret");
    vi.stubEnv("TELEGRAM_BOT_TOKEN", "");
    expect((await testConnection("telegram")).reason).toBe("config");
  });

  it("serviceAccountIsOptional", () => {
    config.mockReturnValueOnce({ clientEmail: "a@b" });
    expect(serviceAccount()).toBe("a@b");
    config.mockImplementationOnce(() => { throw new Error("not set"); });
    expect(serviceAccount()).toBeUndefined();
    expect([isConnection("ga"), isConnection("toString")]).toEqual([true, false]);
  });
});
