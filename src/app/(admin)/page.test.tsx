import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/lib/checks", () => ({
  runAllChecks: async () => [
    { key: "import", label: "Import", status: "green", value: "3156 publiés", rule: "import récent" },
    { key: "mapTiles", label: "Fonds de carte", status: "red", value: "CLÉ REQUISE", detail: "tuile filigranée" },
    { key: "server", label: "Serveur", status: "unknown", value: "indisponible" },
  ],
  withTimeout: <T,>(p: Promise<T>) => p,
}));
vi.mock("@/lib/ga", () => ({ gaDay: async () => { throw new Error("GA down"); } }));
vi.mock("@/lib/ops", () => ({
  recentRuns: async () => [{ job: "INGESTION", status: "SUCCESS", counts: { published: 3156 }, started_at: new Date() }],
  openInboxCount: async () => 3,
  alertStates: async () => { throw new Error("db down"); },
}));
vi.mock("@/lib/activity", () => ({ recentActivity: async () => [{ at: new Date(), text: "Import paris.fr : 3156 publiés", tone: "good" }] }));
vi.mock("@/lib/catalog-db", () => ({ countTabs: async () => ({ problems: 42 }) }));

const { default: OverviewPage } = await import("@/app/(admin)/page");

describe("overview", () => {
  it("overviewRendersWhenGaAndAlertStateFail", async () => {
    const html = renderToStaticMarkup(await OverviewPage());
    expect(html).toContain("1 système sur 3 tourne normalement.");
    expect(html).toContain("Fonds de carte : CLÉ REQUISE (tuile filigranée).");
    expect(html).toContain("Corriger 42 événements");
    expect(html).toContain("Audience indisponible");
    expect(html).toMatch(/>3<\/span><span[^>]*>messages ouverts/);
    expect(html).toContain("Import paris.fr : 3156 publiés");
    // The red check opens by default with its actions.
    expect(html).toContain("Couper 24 h");
  });
});
