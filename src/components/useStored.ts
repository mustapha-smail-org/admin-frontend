"use client";

import { useCallback, useSyncExternalStore } from "react";

// A small preference remembered by this browser; kept in memory when storage is blocked.
const memory = new Map<string, string>();
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
function read(key: string): string | undefined {
  try { return memory.get(key) ?? localStorage.getItem(key) ?? undefined; } catch { return memory.get(key); }
}

export function useStored(name: string, fallback: string): [string, (v: string) => void] {
  const key = `ps:${name}`;
  const value = useSyncExternalStore(subscribe, () => read(key) ?? fallback, () => fallback);
  const set = useCallback((v: string) => {
    memory.set(key, v);
    try { localStorage.setItem(key, v); } catch { /* memory is enough */ }
    listeners.forEach((fn) => fn());
  }, [key]);
  return [value, set];
}

export function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (fn) => { const m = matchMedia(query); m.addEventListener("change", fn); return () => m.removeEventListener("change", fn); },
    () => matchMedia(query).matches,
    () => false,
  );
}
