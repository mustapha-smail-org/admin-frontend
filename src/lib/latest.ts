// Fetch JSON; a newer call aborts the previous one and a superseded response resolves to undefined.
export function latestFetcher() {
  let current: AbortController | undefined;
  return async function load<T>(url: string): Promise<T | undefined> {
    current?.abort();
    const mine = (current = new AbortController());
    try {
      const res = await fetch(url, { signal: mine.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const body = (await res.json()) as T;
      return mine === current ? body : undefined;
    } catch (e) {
      if (mine.signal.aborted) return undefined;
      throw e;
    }
  };
}
