import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("@/lib/checks", () => ({
  runAllChecks: async () => [
    { key: "import", label: "Import", status: "green", value: "3156 publiés" },
    { key: "mapTiles", label: "Fonds de carte", status: "unknown", value: "indisponible" },
  ],
  withTimeout: <T,>(p: Promise<T>) => p,
}));
vi.mock("@/lib/ga", () => ({ gaDay: async () => { throw new Error("GA down"); } }));
vi.mock("@/lib/ops", () => ({
  recentRuns: async () => [{ job: "INGESTION", status: "SUCCESS", counts: { published: 3156 }, started_at: new Date() }],
  openInboxCount: async () => 3,
  alertStates: async () => { throw new Error("db down"); },
}));

const { default: OverviewPage } = await import("@/app/(admin)/page");

describe("overview", () => {
  it("overviewRendersWhenGaFails", async () => {
    const html = renderToStaticMarkup(await OverviewPage());
    expect(html).toContain("3156 publiés");
    expect(html).toContain("Fonds de carte");
    expect(html).toMatch(/Audience[^<]*indisponible/);
    expect(html).toContain("3 ouverts");
  });
});
