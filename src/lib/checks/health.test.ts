import { afterEach, describe, expect, it, vi } from "vitest";

const catalogHealth = vi.fn();
vi.mock("@/lib/ops", () => ({ catalogHealth }));

const { freshnessCheck } = await import("@/lib/checks/freshness");
const { dataQualityCheck } = await import("@/lib/checks/dataQuality");

const H = { live_events: 2000, live_no_coords: 0, inverted_display_times: 0, newest_source_update: new Date() };
const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000);

afterEach(() => catalogHealth.mockReset());

describe("freshnessCheck", () => {
  it("green when recent and catalog is populated", async () => {
    catalogHealth.mockResolvedValue({ ...H, newest_source_update: hoursAgo(5) });
    const r = await freshnessCheck.run();
    expect(r.status).toBe("green");
    expect(r.value).toBe("il y a 5 h");
  });

  it("red at 48 h or more", async () => {
    catalogHealth.mockResolvedValue({ ...H, newest_source_update: hoursAgo(49) });
    expect((await freshnessCheck.run()).status).toBe("red");
  });

  it("red when the catalog is nearly empty", async () => {
    catalogHealth.mockResolvedValue({ ...H, live_events: 1000, newest_source_update: hoursAgo(1) });
    expect((await freshnessCheck.run()).status).toBe("red");
  });

  it("red when there has never been an update", async () => {
    catalogHealth.mockResolvedValue({ ...H, newest_source_update: null });
    expect(await freshnessCheck.run()).toEqual({ status: "red", value: "aucune mise à jour" });
  });
});

describe("dataQualityCheck", () => {
  it("green when clean", async () => {
    catalogHealth.mockResolvedValue(H);
    expect((await dataQualityCheck.run()).status).toBe("green");
  });

  it("red on any inverted display time", async () => {
    catalogHealth.mockResolvedValue({ ...H, inverted_display_times: 1 });
    const r = await dataQualityCheck.run();
    expect(r.status).toBe("red");
    expect(r.value).toBe("1 problèmes");
  });

  it("coordinates threshold: 4% ok, 5% red", async () => {
    catalogHealth.mockResolvedValue({ ...H, live_no_coords: 80 });
    expect((await dataQualityCheck.run()).status).toBe("green");
    catalogHealth.mockResolvedValue({ ...H, live_no_coords: 100 });
    expect((await dataQualityCheck.run()).status).toBe("red");
  });

  it("empty catalog does not divide by zero", async () => {
    catalogHealth.mockResolvedValue({ ...H, live_events: 0 });
    expect((await dataQualityCheck.run()).status).toBe("green");
  });
});
