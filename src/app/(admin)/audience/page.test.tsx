import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { SourceError } from "@/lib/source-error";

const ga = vi.fn(), gsc = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({}), usePathname: () => "/audience", useSearchParams: () => new URLSearchParams() }));
vi.mock("@/lib/ga", () => ({ getGaSummary: ga }));
vi.mock("@/lib/gsc", () => ({ getGscSummary: gsc, endedPagesWithImpressions: async () => [] }));
vi.mock("@/lib/checks", () => ({ withTimeout: <T,>(p: Promise<T>) => p }));
const { default: AudiencePage } = await import("@/app/(admin)/audience/page");
const render = async (q: object) => renderToStaticMarkup(await AudiencePage({ searchParams: Promise.resolve(q) }));

const summary = (users: number) => ({
  value: { users, sessions: 5, views: 9, engagementSec: 84, prev: { users: 10, sessions: 5, views: 3 }, series: [{ at: "2026-12-01", value: users, prev: 1 }], sources: [{ key: "(direct)", sessions: 5 }], pages: [], devices: [] },
  at: 0, stale: false,
});
beforeEach(() => { ga.mockReset().mockResolvedValue(summary(8)); gsc.mockReset(); });

describe("audience", () => {
  it("showsTheChosenDatesComparedWithBefore", async () => {
    const html = await render({ from: "2026-12-01", to: "2026-12-05" });
    expect(ga).toHaveBeenCalledWith({ from: "2026-12-01", to: "2026-12-05" });
    expect(gsc).not.toHaveBeenCalled();
    expect(html).toContain("−20 %");
    expect(html).toContain("Accès direct");
    expect(html).toContain("1 min 24");
    expect(html).not.toContain("NaN");
    expect(await render({ p: "7", cmp: "0" })).not.toContain("−20 %");
  });

  it("anEmptyPeriodSuggestsALongerOne", async () => {
    ga.mockResolvedValue({ ...summary(0), value: { ...summary(0).value, views: 0 } });
    expect(await render({ p: "today" })).toContain("Voir 90 jours");
  });

  it("searchConsoleFailureSaysWhyAndWhereToFixIt", async () => {
    gsc.mockRejectedValue(new SourceError("x", "disabled"));
    const html = await render({ tab: "gsc" });
    expect(html).toContain("API désactivée chez Google");
    expect(html).toContain("/connections?fix=gsc");
  });

  it("daysGoogleHasNotPublishedAreNotAnError", async () => {
    expect(await render({ tab: "gsc", p: "today" })).toContain("Google n’a pas encore ces chiffres");
    expect(gsc).not.toHaveBeenCalled();
  });
});
