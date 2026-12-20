import { cached, type Cached, type Period } from "@/lib/audience-cache";
import { buildGaConfig, googleClient } from "@/lib/ga";
import { getPool } from "@/lib/db";

// Same service account as GA; it must be added as a user of the Search Console property.
const SCOPES = ["https://www.googleapis.com/auth/webmasters.readonly"];
const DELAY_DAYS = 2; // Search Console data lags ~2 days

type Row = { keys: string[]; clicks: number; impressions: number; ctr: number; position: number };
export type GscSummary = {
  clicks: number; impressions: number; ctr: number; position: number;
  prev: { clicks: number; impressions: number };
  days: { date: string; clicks: number }[];
  queries: { key: string; clicks: number; impressions: number }[];
  pages: { key: string; clicks: number; impressions: number }[];
};

const iso = (d: Date) => d.toISOString().slice(0, 10);

export function getGscSummary(period: Period): Promise<Cached<GscSummary>> {
  return cached("gsc", period, async () => {
    const site = process.env.GSC_SITE_URL;
    if (!site) throw new Error("GSC_SITE_URL is not set");
    const { token } = await googleClient(buildGaConfig(), SCOPES).getAccessToken();
    if (!token) throw new Error("GSC auth returned no access token");
    const end = new Date(Date.now() - DELAY_DAYS * 86_400_000);
    const start = new Date(end.getTime() - (period - 1) * 86_400_000);
    const prevStart = new Date(start.getTime() - period * 86_400_000);
    const q = async (dimension: string, rowLimit: number, from = start): Promise<Row[]> => {
      const res = await fetch(`https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(site)}/searchAnalytics/query`, {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: JSON.stringify({ startDate: iso(from), endDate: iso(end), dimensions: [dimension], rowLimit }),
        signal: AbortSignal.timeout(5_000),
      });
      if (!res.ok) throw new Error(`Search Console API ${res.status}`);
      return ((await res.json()) as { rows?: Row[] }).rows ?? [];
    };
    // One date query spans both periods; split it client-side.
    const [allDays, queries, pages] = await Promise.all([q("date", 200, prevStart), q("query", 10), q("page", 500)]);
    const days = allDays.filter((r) => r.keys[0] >= iso(start));
    const before = allDays.filter((r) => r.keys[0] < iso(start));
    const sum = (rs: Row[], k: "clicks" | "impressions") => rs.reduce((s, r) => s + r[k], 0);
    const clicks = days.reduce((s, r) => s + r.clicks, 0);
    const impressions = days.reduce((s, r) => s + r.impressions, 0);
    const slim = (r: Row) => ({ key: r.keys[0], clicks: r.clicks, impressions: r.impressions });
    return {
      clicks, impressions, ctr: impressions ? clicks / impressions : 0,
      prev: { clicks: sum(before, "clicks"), impressions: sum(before, "impressions") },
      // impression-weighted average position
      position: impressions ? days.reduce((s, r) => s + r.position * r.impressions, 0) / impressions : 0,
      days: days.map((r) => ({ date: r.keys[0], clicks: r.clicks })),
      queries: queries.map(slim),
      pages: pages.map(slim),
    };
  });
}

/** Slug of a public event URL, or undefined for any other page. */
export function eventSlug(url: string): string | undefined {
  try {
    const m = /^\/events\/([^/]+)\/?$/.exec(new URL(url).pathname);
    return m ? decodeURIComponent(m[1]) : undefined;
  } catch {
    return undefined;
  }
}

export type EndedPage = { slug: string; title: string; end_date: Date | null; impressions: number; clicks: number };

export async function endedPagesWithImpressions(period: Period): Promise<EndedPage[]> {
  const stats = new Map<string, { clicks: number; impressions: number }>();
  for (const p of (await getGscSummary(period)).value.pages) {
    const slug = eventSlug(p.key);
    if (slug) stats.set(slug, p);
  }
  if (!stats.size) return [];
  const { rows } = await getPool().query<{ slug: string; title: string; end_date: Date | null }>(
    "select slug, title, end_date from admin_api.events_v where slug = any($1) and not live",
    [[...stats.keys()]],
  );
  return rows
    .map((r) => ({ ...r, ...stats.get(r.slug)! }))
    .sort((a, b) => b.impressions - a.impressions);
}
