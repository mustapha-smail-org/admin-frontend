import { beforeEach, describe, expect, it, vi } from "vitest";

const query = vi.fn<(sql: string, params: unknown[]) => Promise<{ rows: unknown[] }>>(async () => ({ rows: [] }));
vi.mock("@/lib/db", () => ({ getPool: () => ({ query }) }));
vi.mock("@/lib/telegram", () => ({ notify: vi.fn(async () => {}) }));
const auth = vi.fn(async () => true);
vi.mock("@/lib/guard", () => ({ isAuthenticated: () => auth() }));

const { validateConfig } = await import("@/lib/settings-validate");
const { saveConfig, listConfig, muteAlert, listJournal } = await import("@/lib/settings-db");
const { POST: testAlert } = await import("@/app/api/settings/test-alert/route");
const { CHECKS } = await import("@/lib/checks");
const { notify } = await import("@/lib/telegram");

beforeEach(() => {
  query.mockClear();
  vi.mocked(notify).mockClear();
  auth.mockResolvedValue(true);
  process.env.ADMIN_USERNAME = "mustapha";
});

describe("settings", () => {
  it("durationFieldRejectsP1M", () => {
    expect(validateConfig("enrichment.interval", "DURATION", "P1M")).toBeTruthy();
    for (const bad of ["P", "PT", "P1DT", "PT5M30", "5M", "PT1.1234567890S"]) {
      expect(validateConfig("enrichment.interval", "DURATION", bad)).toBeTruthy();
    }
    for (const ok of ["PT5M", "P1D", "PT1H30M", "PT0.5S"]) expect(validateConfig("enrichment.interval", "DURATION", ok)).toBeUndefined();
    expect(validateConfig("enrichment.batch-size", "INT", "51")).toBeTruthy();
    expect(validateConfig("enrichment.batch-size", "INT", "50")).toBeUndefined();
    expect(validateConfig("enrichment.daily-budget", "INT", "501")).toBeTruthy();
    expect(validateConfig("other", "INT", "2147483648")).toBeTruthy();
    expect(validateConfig("x", "BOOL", "yes")).toBeTruthy();
  });

  it("savedValueShowsActorAndTime", async () => {
    query.mockResolvedValueOnce({ rows: [{ type: "DURATION" }] });
    await saveConfig("enrichment.interval", "PT10M");
    expect(query.mock.calls[1][0]).toContain("admin_api.set_runtime_config(");
    expect(query.mock.calls[1][1]).toEqual(["enrichment.interval", "PT10M", "mustapha"]);
    const at = new Date("2026-12-20T10:00:00Z");
    query.mockResolvedValueOnce({ rows: [{ key: "enrichment.interval", value: "PT10M", type: "DURATION", updated_by: "mustapha", updated_at: at }] });
    expect((await listConfig())[0]).toMatchObject({ updated_by: "mustapha", updated_at: at });
    delete process.env.ADMIN_USERNAME;
    await expect(saveConfig("enrichment.interval", "PT10M")).rejects.toThrow(/ADMIN_USERNAME/);
    process.env.ADMIN_USERNAME = "mustapha";
    query.mockResolvedValueOnce({ rows: [{ type: "DURATION" }] });
    await expect(saveConfig("enrichment.interval", "P1M")).rejects.toThrow(/invalid/);
    expect(query).toHaveBeenCalledTimes(4); // lookup only, no write
  });

  it("testAlertCallsNotify", async () => {
    expect((await testAlert()).status).toBe(200);
    expect(notify).toHaveBeenCalledTimes(1);
    expect(vi.mocked(notify).mock.calls[0][0]).toContain("test");
    auth.mockResolvedValue(false);
    expect((await testAlert()).status).toBe(401);
    expect(notify).toHaveBeenCalledTimes(1);
  });

  it("rejectsBadMutesAndCursorsWithoutQuery", async () => {
    const real = CHECKS[0].key;
    await expect(muteAlert("daily-digest", 1)).rejects.toThrow(/invalid/);
    await expect(muteAlert("foo", 24)).rejects.toThrow(/invalid/);
    await expect(muteAlert(real, 5)).rejects.toThrow(/invalid/);
    await expect(listJournal(undefined, undefined, "garbage")).rejects.toThrow(/cursor/);
    expect(query).not.toHaveBeenCalled();
  });

  it("acceptsMuteOfRealCheck", async () => {
    await muteAlert(CHECKS[0].key, 24);
    expect(query.mock.calls[0][0]).toContain("admin_api.mute_alert(");
    expect((query.mock.calls[0][1][1] as Date).getTime()).toBeGreaterThan(Date.now());
  });
});
