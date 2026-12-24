import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { DEFAULT_CHECKS } from "@/lib/check-defs";

const settings = vi.fn(), states = vi.fn(), gsc = vi.fn(), reports = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/lib/checks", async (orig) => ({
  ...(await orig<typeof import("@/lib/checks")>()),
  runAllChecks: async () => ({
    import: { values: { age: 4 } }, mapTiles: { values: {}, fail: "clé requise" }, sitemap: { values: { coverage: 60, ended: 0 } }, server: { values: {}, unknown: "indisponible" },
  }),
}));
vi.mock("@/lib/settings-db", () => ({ loadAdminSettings: settings }));
vi.mock("@/lib/ga", () => ({ gaDay: async () => { throw new Error("GA down"); }, getGaSummary: async () => { throw new Error("GA down"); } }));
vi.mock("@/lib/gsc", () => ({ getGscSummary: gsc }));
vi.mock("@/lib/homepage", () => ({ homePreview: async () => ({ hero: { id: "e1", title: "Musée Banksy", venue: "Paris", startAt: null, image: "https://cdn.paris.fr/a.jpg" }, selection: [] }) }));
vi.mock("@/lib/ops", () => ({ alertStates: states, openInboxCount: async () => 3, openReportCount: reports, catalogHealth: async () => ({ live_events: 3156 }) }));
vi.mock("@/lib/activity", () => ({ recentActivity: async () => [{ at: new Date(), text: "Import paris.fr : 3156 publiés", tone: "good" }] }));
vi.mock("@/lib/catalog-db", () => ({ countTabs: async () => ({ problems: 42 }) }));

const { default: OverviewPage } = await import("@/app/(admin)/page");
const render = async () => renderToStaticMarkup(await OverviewPage());

beforeEach(() => {
  settings.mockResolvedValue({ checks: DEFAULT_CHECKS });
  states.mockResolvedValue([]);
  reports.mockResolvedValue(0);
  gsc.mockResolvedValue({ value: { series: [{ at: "2026-12-22", value: 38 }] } });
});

describe("overview", () => {
  it("listsWhatNeedsAttentionWorstFirst", async () => {
    const html = await render();
    expect(html).toContain("2 choses à traiter.");
    expect(html.indexOf("clé requise")).toBeLessThan(html.indexOf("Événements présents : 60 %"));
    expect(html).toContain("1 contrôle normal");
    expect(html).toContain('src="https://cdn.paris.fr/a.jpg"');
    expect(html).toContain("42 à corriger");
    expect(html).toContain("Google Analytics ne répond pas");
  });

  it("yourOwnThresholdsAndMutesDecideWhatIsAProblem", async () => {
    settings.mockResolvedValue({ checks: { ...DEFAULT_CHECKS, off: ["server"], limits: { sitemap: { coverage: [50, 30] } } } });
    states.mockResolvedValue([{ check_key: "mapTiles", status: "red", muted_until: new Date(Date.now() + 60_000) }]);
    const html = await render();
    expect(html).toContain("Tout tourne. Rien à traiter.");
    expect(html).toContain("(alerte coupée)");
  });

  it("saysWhySearchConsoleFailsAndListsReports", async () => {
    gsc.mockRejectedValue(new Error("GSC_SITE_URL is not set"));
    reports.mockResolvedValue(2);
    const html = await render();
    expect(html).toContain("4 choses à traiter.");
    expect(html).toContain("Réglage absent ou invalide sur le serveur");
    expect(html).toContain("/connections?fix=gsc");
    expect(html).toMatch(/Aussi :.*2 signalements à lire/);
  });

  it("rendersWithTheDatabaseDown", async () => {
    settings.mockRejectedValue(new Error("db"));
    states.mockRejectedValue(new Error("db"));
    expect(await render()).toContain("2 choses à traiter.");
  });
});
