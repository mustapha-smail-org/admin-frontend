import { HOUR, pct, type Check } from ".";

// Our own site: a refused connection is a real outage (red); only a timeout stays unknown.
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
let readings: Reading[] = [];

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
  if (readings.length && cur.total < readings[readings.length - 1].total) readings = []; // gateway restarted
  readings.push(cur);
  while (readings.length > 1 && readings[1].at <= cur.at - HOUR) readings.shift();
  const base = readings[0];
  if (base === cur) return undefined;
  return { total: cur.total - base.total, s5xx: cur.s5xx - base.s5xx, s429: cur.s429 - base.s429 };
}

export const publicApiCheck: Check = {
  key: "publicApi",
  label: "API publique",
  rule: "réponse en moins de 2 s, moins de 1 % d’erreurs 5xx et aucune réponse 429 sur 1 h",
  async run() {
    const started = Date.now();
    let res: Response;
    try {
      res = await probe("/api/events?limit=1", 2_500);
    } catch (err) {
      if (err instanceof Error && err.name === "TimeoutError") return { status: "red", value: "> 2 s" };
      throw err;
    }
    await res.body?.cancel();
    const ms = Date.now() - started;
    const probeOk = res.status === 200 && ms < 2_000;
    const gw = await gatewayWindow().catch(() => undefined);
    if (!gw) {
      return { status: probeOk ? "green" : "red", value: `${res.status || "injoignable"} en ${ms} ms`, detail: "métriques passerelle indisponibles" };
    }
    const errRate = gw.total ? gw.s5xx / gw.total : 0;
    return {
      status: probeOk && errRate < 0.01 && gw.s429 === 0 ? "green" : "red",
      value: `${pct(1 - errRate)} ok`,
      detail: `sonde ${res.status || "injoignable"} en ${ms} ms · ${gw.s429} réponses 429 sur 1 h`,
    };
  },
};
