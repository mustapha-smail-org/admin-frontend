import { readFileSync } from "node:fs";
import { JWT } from "google-auth-library";
import { cached, type Cached, type Period } from "@/lib/audience-cache";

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

export async function gaDay(day: "today" | "yesterday"): Promise<{ users: number; views: number; topSource?: string }> {
  const cfg = buildGaConfig();
  const { token } = await googleClient(cfg).getAccessToken();
  if (!token) throw new Error("GA auth returned no access token");
  const dateRanges = [{ startDate: day, endDate: day }];
  const res = await fetch(`https://analyticsdata.googleapis.com/v1beta/properties/${cfg.propertyId}:batchRunReports`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({
      requests: [
        { dateRanges, metrics: [{ name: "activeUsers" }, { name: "screenPageViews" }] },
        { dateRanges, dimensions: [{ name: "sessionSource" }], metrics: [{ name: "sessions" }], orderBys: [{ metric: { metricName: "sessions" }, desc: true }], limit: 1 },
      ],
    }),
    signal: AbortSignal.timeout(5_000),
  });
  if (!res.ok) throw new Error(`GA Data API ${res.status}`);
  const { reports = [] } = (await res.json()) as { reports?: { rows?: GaRow[] }[] };
  const totals = reports[0]?.rows?.[0]?.metricValues ?? [];
  return {
    users: Number(totals[0]?.value ?? 0),
    views: Number(totals[1]?.value ?? 0),
    topSource: reports[1]?.rows?.[0]?.dimensionValues?.[0]?.value,
  };
}

export type GaTotals = { users: number; sessions: number; views: number };
export type GaSummary = GaTotals & {
  prev: GaTotals;
  newUsers: number;
  engagementSec: number; // average per active user
  days: { date: string; users: number; views: number }[];
  sources: { key: string; sessions: number }[];
  pages: { key: string; views: number }[];
  devices: { key: string; sessions: number }[];
};

const n = (r: GaRow | undefined, i: number) => Number(r?.metricValues?.[i]?.value ?? 0);
const dim = (r: GaRow) => r.dimensionValues?.[0]?.value ?? "";

export function getGaSummary(period: Period): Promise<Cached<GaSummary>> {
  return cached("ga", period, async () => {
    const cfg = buildGaConfig();
    const { token } = await googleClient(cfg).getAccessToken();
    if (!token) throw new Error("GA auth returned no access token");
    const dateRanges = [{ startDate: `${period - 1}daysAgo`, endDate: "today" }];
    const top = (dimension: string, metric: string) => ({
      dateRanges, dimensions: [{ name: dimension }], metrics: [{ name: metric }],
      orderBys: [{ metric: { metricName: metric }, desc: true }], limit: 10,
    });
    // One batch of 5 reports; the totals report carries the previous period as a second date range.
    const res = await fetch(`https://analyticsdata.googleapis.com/v1beta/properties/${cfg.propertyId}:batchRunReports`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({
        requests: [
          {
            dateRanges: [...dateRanges, { startDate: `${2 * period - 1}daysAgo`, endDate: `${period}daysAgo` }],
            metrics: ["activeUsers", "sessions", "screenPageViews", "newUsers", "userEngagementDuration"].map((name) => ({ name })),
          },
          { dateRanges, dimensions: [{ name: "date" }], metrics: [{ name: "activeUsers" }, { name: "screenPageViews" }], orderBys: [{ dimension: { dimensionName: "date" } }] },
          top("sessionSource", "sessions"),
          top("pagePath", "screenPageViews"),
          top("deviceCategory", "sessions"),
        ],
      }),
      signal: AbortSignal.timeout(5_000),
    });
    if (!res.ok) throw new Error(`GA Data API ${res.status}`);
    const { reports = [] } = (await res.json()) as { reports?: { rows?: GaRow[] }[] };
    const rows = (i: number) => reports[i]?.rows ?? [];
    const range = (k: number) => rows(0).find((r) => dim(r) === `date_range_${k}`);
    const t = range(0), p = range(1);
    const totals = (r?: GaRow): GaTotals => ({ users: n(r, 0), sessions: n(r, 1), views: n(r, 2) });
    return {
      ...totals(t), prev: totals(p),
      newUsers: n(t, 3),
      engagementSec: n(t, 0) ? n(t, 4) / n(t, 0) : 0,
      days: rows(1).map((r) => ({ date: dim(r), users: n(r, 0), views: n(r, 1) })),
      sources: rows(2).map((r) => ({ key: dim(r), sessions: n(r, 0) })),
      pages: rows(3).map((r) => ({ key: dim(r), views: n(r, 0) })),
      devices: rows(4).map((r) => ({ key: dim(r), sessions: n(r, 0) })),
    };
  });
}
