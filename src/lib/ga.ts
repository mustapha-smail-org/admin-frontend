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
