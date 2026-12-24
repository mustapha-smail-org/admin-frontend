import { readFileSync } from "node:fs";
import { JWT } from "google-auth-library";
import { cached, type Cached } from "@/lib/audience-cache";
import { addDays, dayCount, detailOf, paris, previous, type Range, type Sample } from "@/lib/range";
import { googleError, SourceError } from "@/lib/source-error";

// Server-only GA4 service-account client.

const SCOPES = ["https://www.googleapis.com/auth/analytics.readonly"];

export interface GaConfig {
  propertyId: string;
  clientEmail: string;
  privateKey: string;
}

export function buildGaConfig(env: NodeJS.ProcessEnv = process.env): GaConfig {
  const propertyId = env.GA_PROPERTY_ID;
  if (!propertyId) {
    throw new Error("GA_PROPERTY_ID is not set");
  }

  const raw = env.GA_SA_CREDENTIALS
    ?? (env.GA_SA_CREDENTIALS_PATH ? readFileSync(env.GA_SA_CREDENTIALS_PATH, "utf8") : undefined);
  if (!raw) {
    throw new Error("GA service account not set (GA_SA_CREDENTIALS or GA_SA_CREDENTIALS_PATH)");
  }

  let parsed: { client_email?: string; private_key?: string };
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("GA service-account JSON is not valid JSON");
  }
  if (!parsed.client_email || !parsed.private_key) {
    throw new Error("GA service-account JSON missing client_email / private_key");
  }
  return { propertyId, clientEmail: parsed.client_email, privateKey: parsed.private_key };
}

const clients = new Map<string, JWT>();

// One JWT per scope set: GA and Search Console share the service account.
export function googleClient(cfg: GaConfig = buildGaConfig(), scopes: string[] = SCOPES): JWT {
  const k = scopes.join(" ");
  let c = clients.get(k);
  if (!c) clients.set(k, (c = new JWT({ email: cfg.clientEmail, key: cfg.privateKey, scopes })));
  return c;
}

type GaRow = { dimensionValues?: { value: string }[]; metricValues?: { value: string }[] };

async function runReports(requests: object[]): Promise<GaRow[][]> {
  const cfg = buildGaConfig();
  const { token } = await googleClient(cfg).getAccessToken();
  if (!token) throw new SourceError("GA auth returned no access token", "auth");
  const res = await fetch(`https://analyticsdata.googleapis.com/v1beta/properties/${cfg.propertyId}:batchRunReports`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({ requests }),
    signal: AbortSignal.timeout(5_000),
  });
  if (!res.ok) throw await googleError("GA Data API", res);
  const { reports = [] } = (await res.json()) as { reports?: { rows?: GaRow[] }[] };
  return requests.map((_, i) => reports[i]?.rows ?? []);
}

const n = (r: GaRow | undefined, i: number) => Number(r?.metricValues?.[i]?.value ?? 0);
const dim = (r: GaRow, i = 0) => r.dimensionValues?.[i]?.value ?? "";
const dates = (r: Range) => ({ startDate: r.from, endDate: r.to });

export async function gaDay(day: "today" | "yesterday"): Promise<{ users: number; views: number; topSource?: string }> {
  const dateRanges = [{ startDate: day, endDate: day }];
  const [totals, sources] = await runReports([
    { dateRanges, metrics: [{ name: "activeUsers" }, { name: "screenPageViews" }] },
    { dateRanges, dimensions: [{ name: "sessionSource" }], metrics: [{ name: "sessions" }], orderBys: [{ metric: { metricName: "sessions" }, desc: true }], limit: 1 },
  ]);
  return { users: n(totals[0], 0), views: n(totals[0], 1), topSource: sources[0]?.dimensionValues?.[0]?.value };
}

export type GaTotals = { users: number; sessions: number; views: number };
export type GaSummary = GaTotals & {
  prev: GaTotals;
  engagementSec: number; // average per active user
  series: Sample[]; // visitors by hour (up to 2 days) or by day
  sources: { key: string; sessions: number }[];
  pages: { key: string; views: number }[];
  devices: { key: string; sessions: number }[];
};

const two = (h: number) => String(h).padStart(2, "0");
// Every hour or day of the range: Google leaves out the empty ones. Today stops at the current hour.
function slotsOf(r: Range, hourly: boolean, now: { date: string; hour: number }): string[] {
  const days = Array.from({ length: dayCount(r) }, (_, i) => addDays(r.from, i));
  if (!hourly) return days;
  return days.flatMap((d) => Array.from({ length: d === now.date ? now.hour + 1 : 24 }, (_, h) => `${d}T${two(h)}`));
}
// "20261224" or "2026122409" to "2026-12-24" or "2026-12-24T09".
const slotKey = (v: string) => `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6, 8)}${v.length > 8 ? `T${v.slice(8)}` : ""}`;

export function getGaSummary(range: Range): Promise<Cached<GaSummary>> {
  return cached("ga", range, async () => {
    const now = paris(), prev = previous(range), hourly = detailOf(range) === "hour";
    const dateRanges = [dates(range)], both = [dates(range), dates(prev)];
    const top = (dimension: string, metric: string) => ({
      dateRanges, dimensions: [{ name: dimension }], metrics: [{ name: metric }],
      orderBys: [{ metric: { metricName: metric }, desc: true }], limit: 10,
    });
    // Today alone is compared with yesterday at the same hour.
    const sameHour = range.from === now.date && {
      dimensionFilter: { filter: { fieldName: "hour", inListFilter: { values: Array.from({ length: now.hour + 1 }, (_, h) => two(h)) } } },
    };
    const [totals, series, sources, pages, devices] = await runReports([
      { dateRanges: both, metrics: ["activeUsers", "sessions", "screenPageViews", "userEngagementDuration"].map((name) => ({ name })), ...sameHour },
      { dateRanges: both, dimensions: [{ name: hourly ? "dateHour" : "date" }], metrics: [{ name: "activeUsers" }], limit: 2000 },
      top("sessionSource", "sessions"),
      top("pagePath", "screenPageViews"),
      top("deviceCategory", "sessions"),
    ]);
    const t = totals.find((r) => dim(r) === "date_range_0"), p = totals.find((r) => dim(r) === "date_range_1");
    const sum = (r?: GaRow): GaTotals => ({ users: n(r, 0), sessions: n(r, 1), views: n(r, 2) });
    const users = new Map(series.map((r) => [slotKey(dim(r)), n(r, 0)]));
    const before = slotsOf(prev, hourly, now);
    return {
      ...sum(t), prev: sum(p),
      engagementSec: n(t, 0) ? n(t, 3) / n(t, 0) : 0,
      series: slotsOf(range, hourly, now).map((at, i) => ({ at, value: users.get(at) ?? 0, prev: users.get(before[i]) ?? 0 })),
      sources: sources.map((r) => ({ key: dim(r), sessions: n(r, 0) })),
      pages: pages.map((r) => ({ key: dim(r), views: n(r, 0) })),
      devices: devices.map((r) => ({ key: dim(r), sessions: n(r, 0) })),
    };
  });
}
