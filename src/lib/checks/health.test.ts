import { afterEach, describe, expect, it, vi } from "vitest";

const catalogHealth = vi.fn();
vi.mock("@/lib/ops", () => ({ catalogHealth }));

const { freshnessCheck } = await import("@/lib/checks/freshness");
const { dataQualityCheck } = await import("@/lib/checks/dataQuality");

const H = { live_events: 2000, live_no_coords: 0, inverted_display_times: 0, newest_source_update: new Date() };
const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000);

afterEach(() => catalogHealth.mockReset());

describe("freshnessCheck", () => {
  it("measuresAgeAndFailsOnANearlyEmptyCatalog", async () => {
    catalogHealth.mockResolvedValue({ ...H, newest_source_update: hoursAgo(5) });
    expect(await freshnessCheck.run()).toEqual({ values: { age: 5, live: 2000 }, detail: expect.stringMatching(/2.000 événements/) });
    catalogHealth.mockResolvedValue({ ...H, live_events: 1000 });
    expect((await freshnessCheck.run()).fail).toMatch(/1.000 événements/);
    catalogHealth.mockResolvedValue({ ...H, newest_source_update: null });
    expect((await freshnessCheck.run()).fail).toBe("aucune mise à jour");
  });
});

describe("dataQualityCheck", () => {
  it("countsInvertedTimesAndMissingCoordinates", async () => {
    catalogHealth.mockResolvedValue({ ...H, inverted_display_times: 1, live_no_coords: 100 });
    expect((await dataQualityCheck.run()).values).toEqual({ inverted: 1, noCoords: 5 });
    catalogHealth.mockResolvedValue({ ...H, live_events: 0 });
    expect((await dataQualityCheck.run()).values.noCoords).toBe(0);
  });
});
