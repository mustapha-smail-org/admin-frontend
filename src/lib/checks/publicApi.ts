import type { Reading as CheckReading } from "@/lib/check-defs";
import { fr, HOUR, percent, type Check } from "./shared";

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

// blocked: turned away by the gateway's circuit breaker. failed: catalog-service was unreachable, too slow or in error.
type Counts = { total: number; s5xx: number; s429: number; failed: number; blocked: number };
type Sample = Counts & { at: number; open: boolean };
type Window = Counts & { open: boolean; when: string[] };
// On globalThis: the checker and the pages load separate copies of this module.
const store = globalThis as { __gateway?: Sample[] };
const COUNTS = ["total", "s5xx", "s429", "failed", "blocked"] as const;

function parse(text: string, at: number): Sample {
  const r: Sample = { at, total: 0, s5xx: 0, s429: 0, failed: 0, blocked: 0, open: false };
  for (const line of text.split("\n")) {
    const n = Number(line.slice(line.lastIndexOf(" ") + 1));
    if (line.startsWith("resilience4j_circuitbreaker_calls_seconds_count{") && line.includes('kind="failed"')) r.failed += n;
    if (line.startsWith("resilience4j_circuitbreaker_not_permitted_calls_total{")) r.blocked += n;
    if (line.startsWith("resilience4j_circuitbreaker_state{") && line.includes('state="open"') && n === 1) r.open = true;
    if (!line.startsWith("http_server_requests_seconds_count{") || line.includes('uri="/actuator')) continue;
    const status = /status="(\d+)"/.exec(line)?.[1] ?? "";
    r.total += n;
    if (status.startsWith("5")) r.s5xx += n;
    if (status === "429") r.s429 += n;
  }
  return r;
}

const timeFmt = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit" });
const minus = (a: Counts, b: Counts) => Object.fromEntries(COUNTS.map((k) => [k, a[k] - b[k]])) as Counts;

// Delta against the newest reading at least 1 h old (or the oldest we have).
async function gatewayWindow(): Promise<Window | undefined> {
  const url = process.env.GATEWAY_METRICS_URL;
  if (!url) return undefined;
  const res = await fetch(url, { signal: AbortSignal.timeout(5_000) });
  if (!res.ok) return undefined;
  const cur = parse(await res.text(), Date.now());
  let list = (store.__gateway ??= []);
  if (list.length && cur.total < list[list.length - 1].total) list = store.__gateway = []; // gateway restarted
  list.push(cur);
  while (list.length > 1 && list[1].at <= cur.at - HOUR) list.shift();
  if (list.length < 2) return undefined;
  const when = list.slice(1).flatMap((r, i) => {
    const n = r.s5xx - list[i].s5xx;
    return n > 0 ? [`${n} entre ${timeFmt.format(list[i].at)} et ${timeFmt.format(r.at)}`] : [];
  });
  return { ...minus(cur, list[0]), open: cur.open, when };
}

function factsOf(w: Window): [string, string][] {
  const other = Math.max(0, w.s5xx - w.failed - w.blocked);
  const rows: [string, number][] = [
    ["Catalogue injoignable, trop lent ou en erreur", w.failed], ["Refusées par la passerelle, pour laisser le catalogue souffler", w.blocked],
    ["Autres erreurs", other], ["Refusées : trop de requêtes d’un même visiteur (429)", w.s429],
  ];
  const facts = rows.filter(([, n]) => n > 0).map(([label, n]): [string, string] => [label, fr(n)]);
  if (w.when.length) facts.push(["Moment des erreurs", w.when.slice(-4).join(", ")]);
  if (facts.length || w.open) facts.push(["En ce moment", w.open ? "la passerelle bloque les appels au catalogue" : "la passerelle laisse passer les appels"]);
  return facts;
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
    const facts = factsOf(gw);
    if (gw.total < MIN_REQUESTS) return { values: { response }, detail: `${gw.total} requêtes sur 1 h, trop peu pour un taux`, facts };
    return {
      values: { success: percent(gw.total - gw.s5xx, gw.total), response },
      detail: `${fr(gw.s5xx)} erreurs sur ${fr(gw.total)} requêtes en 1 h`,
      facts,
    };
  },
};
