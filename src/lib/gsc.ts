import { cached, type Cached } from "@/lib/audience-cache";
import { buildGaConfig, googleClient } from "@/lib/ga";
import { getPool } from "@/lib/db";
import { addDays, dayCount, previous, type Range, type Sample } from "@/lib/range";
import { googleError, SourceError } from "@/lib/source-error";

// Same service account as GA; it must be added as a user of the Search Console property.
const SCOPES = ["https://www.googleapis.com/auth/webmasters.readonly"];

type Row = { keys: string[]; clicks: number; impressions: number; ctr: number; position: number };
export type GscSummary = {
  clicks: number; impressions: number; ctr: number; position: number;
  prev: { clicks: number; impressions: number };
  series: Sample[]; // clicks by day
  queries: { key: string; clicks: number; impressions: number }[];
  pages: { key: string; clicks: number; impressions: number }[];
};

async function query(range: Range, dimension: string, rowLimit: number): Promise<Row[]> {
  const site = process.env.GSC_SITE_URL;
  if (!site) throw new Error("GSC_SITE_URL is not set");
  const { token } = await googleClient(buildGaConfig(), SCOPES).getAccessToken();
  if (!token) throw new SourceError("GSC auth returned no access token", "auth");
  const res = await fetch(`https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(site)}/searchAnalytics/query`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({ startDate: range.from, endDate: range.to, dimensions: [dimension], rowLimit }),
    signal: AbortSignal.timeout(5_000),
  });
  if (!res.ok) throw await googleError("Search Console API", res);
  return ((await res.json()) as { rows?: Row[] }).rows ?? [];
}

// Cheapest real call, for the Connexions screen.
export const pingGsc = (day: string) => query({ from: day, to: day }, "date", 1);

// range must already stop at the last published day (range.ts published()).
export function getGscSummary(range: Range): Promise<Cached<GscSummary>> {
  return cached("gsc", range, async () => {
    const prev = previous(range);
    // One date query spans both periods; split it here.
    const [all, queries, pages] = await Promise.all([
      query({ from: prev.from, to: range.to }, "date", 1000), query(range, "query", 10), query(range, "page", 500),
    ]);
    const days = all.filter((r) => r.keys[0] >= range.from), before = all.filter((r) => r.keys[0] < range.from);
    const sum = (rs: Row[], k: "clicks" | "impressions") => rs.reduce((s, r) => s + r[k], 0);
    const clicks = sum(days, "clicks"), impressions = sum(days, "impressions");
    const byDay = new Map(all.map((r) => [r.keys[0], r.clicks]));
    const slim = (r: Row) => ({ key: r.keys[0], clicks: r.clicks, impressions: r.impressions });
    return {
      clicks, impressions, ctr: impressions ? clicks / impressions : 0,
      prev: { clicks: sum(before, "clicks"), impressions: sum(before, "impressions") },
      // impression-weighted average position
      position: impressions ? days.reduce((s, r) => s + r.position * r.impressions, 0) / impressions : 0,
      series: Array.from({ length: dayCount(range) }, (_, i) => ({
        at: addDays(range.from, i), value: byDay.get(addDays(range.from, i)) ?? 0, prev: byDay.get(addDays(prev.from, i)) ?? 0,
      })),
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

export async function endedPagesWithImpressions(range: Range): Promise<EndedPage[]> {
  const stats = new Map<string, { clicks: number; impressions: number }>();
  for (const p of (await getGscSummary(range)).value.pages) {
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
