import { readFileSync } from "node:fs";
import { JWT } from "google-auth-library";

// Server-only GA4 service-account client. Report queries are rebuilt with the Audience screen.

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

let jwtClient: JWT | undefined;

export function googleClient(cfg: GaConfig = buildGaConfig()): JWT {
  jwtClient ??= new JWT({ email: cfg.clientEmail, key: cfg.privateKey, scopes: SCOPES });
  return jwtClient;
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
