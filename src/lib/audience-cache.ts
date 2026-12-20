export type Period = 7 | 28 | 90;
export type Source = "ga" | "gsc";

export const parsePeriod = (v: unknown): Period => (v === "7" || v === 7 ? 7 : v === "90" || v === 90 ? 90 : 28);
export const isSource = (v: unknown): v is Source => v === "ga" || v === "gsc";

const TTL = 60 * 60_000;
const THROTTLE = 5 * 60_000;
const FAIL_TTL = 60_000;
// In-memory, per process (single container). Concurrent loads share one promise;
// a failure is remembered for 60 s, and a stale value outlives a failed reload.
type Entry = { at: number; value?: unknown; error?: unknown; failedAt?: number; stale?: boolean };
const cache = new Map<string, Entry>();
const inflight = new Map<string, Promise<unknown>>();
const lastRefresh = new Map<Source, number>();

export function cached<T>(source: Source, period: Period, load: () => Promise<T>): Promise<T> {
  const key = `${source}:${period}`;
  const e = cache.get(key);
  const now = Date.now();
  if (e && "value" in e && !e.stale && now - e.at < TTL) return Promise.resolve(e.value as T);
  if (e?.failedAt !== undefined && now - e.failedAt < FAIL_TTL) {
    return "value" in e ? Promise.resolve(e.value as T) : Promise.reject(e.error);
  }
  const running = inflight.get(key);
  if (running) return running as Promise<T>;
  const p = load()
    .then((value) => { cache.set(key, { at: Date.now(), value }); return value; })
    .catch((error) => {
      if (e && "value" in e) { cache.set(key, { ...e, failedAt: Date.now() }); return e.value as T; }
      cache.set(key, { at: Date.now(), error, failedAt: Date.now() });
      throw error;
    })
    .finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}

/** Once per 5 min per source, globally; when allowed, marks that source's entries stale. */
export function refreshAllowed(source: Source): boolean {
  const last = lastRefresh.get(source);
  if (last !== undefined && Date.now() - last < THROTTLE) return false;
  lastRefresh.set(source, Date.now());
  for (const [k, e] of cache) if (k.startsWith(`${source}:`)) { e.stale = true; delete e.failedAt; }
  return true;
}
