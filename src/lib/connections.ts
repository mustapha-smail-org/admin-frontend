import { databaseCheck } from "@/lib/checks/database";
import { mapTilesCheck } from "@/lib/checks/mapTiles";
import { probe } from "@/lib/checks/publicApi";
import { withTimeout } from "@/lib/checks";
import type { Connection, ConnectionKey } from "@/lib/connection-types";
import { buildGaConfig, gaDay } from "@/lib/ga";
import { pingGsc } from "@/lib/gsc";
import { addDays, GSC_DELAY, paris, shortDay } from "@/lib/range";
import { REASON_TEXT, reasonOf, SourceError, type Reason } from "@/lib/source-error";

async function telegram(): Promise<string> {
  const token = process.env.TELEGRAM_BOT_TOKEN, chat = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chat) throw new SourceError("telegram", "config");
  let res: Response;
  try {
    res = await fetch(`https://api.telegram.org/bot${token}/getChat?chat_id=${encodeURIComponent(chat)}`, { signal: AbortSignal.timeout(5_000) });
  } catch {
    throw new SourceError("telegram", "down"); // the original error may quote the URL, which holds the token
  }
  if (res.ok) return "Le bot peut écrire dans la conversation principale";
  throw new SourceError(`telegram ${res.status}`, res.status === 401 || res.status === 404 ? "auth" : res.status >= 500 ? "down" : "denied");
}

// Each probe makes one real, cheap call and says what it saw.
const PROBES: Record<ConnectionKey, () => Promise<string>> = {
  ga: async () => `${(await gaDay("today")).users} visiteurs aujourd’hui`,
  gsc: async () => {
    const day = addDays(paris().date, -GSC_DELAY);
    await pingGsc(day);
    return `Chiffres jusqu’au ${shortDay(day)}`;
  },
  telegram,
  carto: async () => {
    const r = await mapTilesCheck.run();
    if (r.fail) throw new SourceError(r.fail, r.fail === "clé requise" ? "auth" : "down");
    return "Les fonds de carte sont servis sans filigrane";
  },
  database: async () => (await databaseCheck.run()).detail ?? "Répond",
  site: async () => {
    const started = Date.now(), res = await probe("/api/events?limit=1");
    await res.body?.cancel();
    if (res.status !== 200) throw new SourceError(`site ${res.status}`, "down");
    return `Répond en ${((Date.now() - started) / 1000).toFixed(1).replace(".", ",")} s`;
  },
};

export async function testConnection(key: ConnectionKey): Promise<Connection> {
  try {
    return { key, ok: true, detail: await withTimeout(PROBES[key](), 8_000) };
  } catch (err) {
    const reason: Reason = reasonOf(err);
    return { key, ok: false, reason, detail: REASON_TEXT[reason] };
  }
}

// Shown so it can be copied into Search Console; it is an address, not a secret.
export function serviceAccount(): string | undefined {
  try { return buildGaConfig().clientEmail; } catch { return undefined; }
}
