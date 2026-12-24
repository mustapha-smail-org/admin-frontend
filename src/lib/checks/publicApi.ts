import type { Reading as CheckReading } from "@/lib/check-defs";
import { HOUR, percent, type Check } from "./shared";

// Our own site: a refused connection is a real outage, returned as status 0; a timeout is thrown.
export async function probe(path: string, timeoutMs = 5_000): Promise<Response> {
  const base = process.env.PUBLIC_SITE_URL;
  if (!base) throw new Error("PUBLIC_SITE_URL is not set");
  try {
    return await fetch(new URL(path, base), { signal: AbortSignal.timeout(timeoutMs), cache: "no-store" });
  } catch (err) {
    if (err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError")) throw err;
    return Response.error();
  }
}

type Reading = { at: number; total: number; s5xx: number; s429: number };
// On globalThis: the checker and the pages load separate copies of this module.
const store = globalThis as { __gateway?: Reading[] };

function parse(text: string, at: number): Reading {
  const r = { at, total: 0, s5xx: 0, s429: 0 };
  for (const line of text.split("\n")) {
    if (!line.startsWith("http_server_requests_seconds_count{") || line.includes('uri="/actuator')) continue;
    const n = Number(line.slice(line.lastIndexOf(" ") + 1));
    const status = /status="(\d+)"/.exec(line)?.[1] ?? "";
    r.total += n;
    if (status.startsWith("5")) r.s5xx += n;
    if (status === "429") r.s429 += n;
  }
  return r;
}

// Delta against the newest reading at least 1 h old (or the oldest we have).
async function gatewayWindow(): Promise<Omit<Reading, "at"> | undefined> {
  const url = process.env.GATEWAY_METRICS_URL;
  if (!url) return undefined;
  const res = await fetch(url, { signal: AbortSignal.timeout(5_000) });
  if (!res.ok) return undefined;
  const cur = parse(await res.text(), Date.now());
  let readings = (store.__gateway ??= []);
  if (readings.length && cur.total < readings[readings.length - 1].total) readings = store.__gateway = []; // gateway restarted
  readings.push(cur);
  while (readings.length > 1 && readings[1].at <= cur.at - HOUR) readings.shift();
  const base = readings[0];
  if (base === cur) return undefined;
  return { total: cur.total - base.total, s5xx: cur.s5xx - base.s5xx, s429: cur.s429 - base.s429 };
}

const PROBE_MS = 10_000;
const MIN_REQUESTS = 20; // below this, one failed request would look like an outage

export const publicApiCheck: Check = {
  key: "publicApi",
  async run(): Promise<CheckReading> {
    const started = Date.now();
    let res: Response;
    try {
      res = await probe("/api/events?limit=1", PROBE_MS);
    } catch (err) {
      if (err instanceof Error && err.name === "TimeoutError") return { values: { response: PROBE_MS / 1000 }, detail: "pas de réponse en 10 s" };
      throw err;
    }
    await res.body?.cancel();
    const response = (Date.now() - started) / 1000;
    if (res.status !== 200) return { values: {}, fail: res.status ? `HTTP ${res.status}` : "injoignable" };
    const gw = await gatewayWindow().catch(() => undefined);
    if (!gw) return { values: { response }, detail: "métriques passerelle indisponibles" };
    if (gw.total < MIN_REQUESTS) return { values: { response }, detail: `${gw.total} requêtes sur 1 h, trop peu pour un taux` };
    return {
      values: { success: percent(gw.total - gw.s5xx, gw.total), response },
      detail: `${gw.s5xx} erreurs et ${gw.s429} réponses 429 sur ${gw.total} requêtes`,
    };
  },
};
