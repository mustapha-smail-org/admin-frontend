import { getPool } from "@/lib/db";
import { sessionIssuedAt } from "@/lib/session";
import { actor } from "@/lib/settings-db";

// "Tout déconnecter": sessions opened before the saved instant are refused.
const KEY = "admin.sessions-valid-after";
const TTL = 30_000;
// On globalThis: the proxy and the route handlers load separate copies of this module.
const store = globalThis as { __validAfter?: { at: number; value: number } };

async function validAfter(): Promise<number> {
  const c = store.__validAfter;
  if (c && Date.now() - c.at < TTL) return c.value;
  // Database down: keep the last known instant, so an outage does not lock the admin out of the error page.
  let value = c?.value ?? 0;
  try {
    const { rows } = await getPool().query("select value from admin_api.runtime_config_v where key = $1", [KEY]);
    value = Number(rows[0]?.value) || 0;
  } catch (err) {
    console.error(`sessions: ${err instanceof Error ? err.name : "error"}`);
  }
  store.__validAfter = { at: Date.now(), value };
  return value;
}

export async function isRevoked(token: string | undefined): Promise<boolean> {
  return !token || sessionIssuedAt(token) < (await validAfter());
}

export async function revokeAllSessions(now = Date.now()): Promise<void> {
  // Tokens carry whole seconds: the next one would otherwise look older than this instant.
  const value = Math.floor(now / 1000) * 1000 + 1000;
  await getPool().query("select admin_api.set_runtime_config($1, $2, $3)", [KEY, String(value), actor()]);
  store.__validAfter = { at: now, value };
}
