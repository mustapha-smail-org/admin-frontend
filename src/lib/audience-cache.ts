import type { Range } from "@/lib/range";

export type Source = "ga" | "gsc";

export const isSource = (v: unknown): v is Source => v === "ga" || v === "gsc";

const TTL = 60 * 60_000;
const THROTTLE = 5 * 60_000;
const FAIL_TTL = 60_000;
const MAX_ENTRIES = 40; // any date range can be asked for
// In-memory, per process (single container). Concurrent loads share one promise;
// a failure is remembered for 60 s, and a stale value outlives a failed reload.
type Entry = { at: number; value?: unknown; error?: unknown; failedAt?: number; stale?: boolean };
const cache = new Map<string, Entry>();
const inflight = new Map<string, Promise<unknown>>();
const lastRefresh = new Map<Source, number>();

function put(key: string, e: Entry): void {
  cache.delete(key);
  cache.set(key, e);
  for (const k of cache.keys()) if (cache.size > MAX_ENTRIES) cache.delete(k); else break;
}

export type Cached<T> = { value: T; at: number; stale: boolean };

export function cached<T>(source: Source, range: Range, load: () => Promise<T>): Promise<Cached<T>> {
  const key = `${source}:${range.from}:${range.to}`;
  const e = cache.get(key);
  const now = Date.now();
  const old = (): Cached<T> => ({ value: e!.value as T, at: e!.at, stale: true });
  if (e && "value" in e && !e.stale && now - e.at < TTL) return Promise.resolve({ value: e.value as T, at: e.at, stale: false });
  if (e?.failedAt !== undefined && now - e.failedAt < FAIL_TTL) {
    return "value" in e ? Promise.resolve(old()) : Promise.reject(e.error);
  }
  const running = inflight.get(key);
  if (running) return running as Promise<Cached<T>>;
  const p = load()
    .then((value) => { const at = Date.now(); put(key, { at, value }); return { value, at, stale: false }; })
    .catch((error) => {
      if (e && "value" in e) { put(key, { ...e, failedAt: Date.now() }); return old(); }
      put(key, { at: Date.now(), error, failedAt: Date.now() });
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
