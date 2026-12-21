import { afterEach, describe, expect, it, vi } from "vitest";
import { homePreview, pickHome, type HomeEvent } from "@/lib/homepage";

const ev = (id: string, hasImage = true): HomeEvent => ({ id, slug: id, title: id, venue: null, startAt: null, hasImage, rank: null });

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("homepage preview", () => {
  it("heroIsTodaysFirstWithImageThenFallbacks", () => {
    expect(pickHome([ev("a", false), ev("b")], [ev("b"), ev("c"), ev("d"), ev("e"), ev("f")])).toEqual({
      hero: ev("b"), selection: [ev("c"), ev("d"), ev("e"), ev("f")],
    });
    expect(pickHome([ev("a", false)], []).hero).toEqual(ev("a", false));
    expect(pickHome([], [ev("w", false), ev("x")]).hero).toEqual(ev("x"));
    expect(pickHome([], [])).toEqual({ hero: undefined, selection: [] });
  });

  it("readsThePublicApiLikeTheSite", async () => {
    vi.stubEnv("PUBLIC_SITE_URL", "https://panamespot.fr");
    const urls: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (u: URL) => {
      urls.push(String(u));
      const items = [{ id: "1", slug: "s", title: "T", venue: "V", startAt: null, imageUrl: "https://x/i.jpg", enrichment: { rankScore: 0.8 } }];
      return new Response(JSON.stringify({ items }));
    }));
    const p = await homePreview();
    expect(p.hero).toMatchObject({ id: "1", hasImage: true, rank: 0.8 });
    expect(urls).toContain("https://panamespot.fr/api/events?period=TODAY&sort=RELEVANCE&limit=6");
    expect(urls).toContain("https://panamespot.fr/api/events?period=THIS_WEEK&sort=RELEVANCE&limit=12");
  });
});
