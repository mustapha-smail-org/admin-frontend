export type Period = 7 | 28 | 90;
export type Source = "ga" | "gsc";

export const parsePeriod = (v: unknown): Period => (v === "7" || v === 7 ? 7 : v === "90" || v === 90 ? 90 : 28);
export const isSource = (v: unknown): v is Source => v === "ga" || v === "gsc";

const TTL = 60 * 60_000;
const THROTTLE = 5 * 60_000;
// In-memory, per process (single container). Failures are never cached.
const cache = new Map<string, { at: number; value: unknown }>();
const lastRefresh = new Map<Source, number>();

export async function cached<T>(source: Source, period: Period, load: () => Promise<T>): Promise<T> {
  const key = `${source}:${period}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.value as T;
  const value = await load();
  cache.set(key, { at: Date.now(), value });
  return value;
}

/** Once per 5 min per source, globally; when allowed, drops that source's cache. */
export function refreshAllowed(source: Source): boolean {
  const last = lastRefresh.get(source);
  if (last !== undefined && Date.now() - last < THROTTLE) return false;
  lastRefresh.set(source, Date.now());
  for (const k of cache.keys()) if (k.startsWith(`${source}:`)) cache.delete(k);
  return true;
}
