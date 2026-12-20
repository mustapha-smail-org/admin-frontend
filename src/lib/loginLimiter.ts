import { notify } from "@/lib/telegram";

const IP_WINDOW_MS = 15 * 60_000;
const IP_MAX_FAILURES = 5;
const ALERT_WINDOW_MS = 60 * 60_000;
const ALERT_THRESHOLD = 20;

// shortcut: in-memory, single container only; move to the DB if admin ever runs replicated.
export function createLoginLimiter(send: (text: string) => Promise<unknown> = notify) {
  const byIp = new Map<string, number[]>();
  const all: number[] = [];
  let alertedAt = -Infinity;
  let sweptAt = -Infinity;

  const recent = (ip: string, now: number) => (byIp.get(ip) ?? []).filter((t) => now - t < IP_WINDOW_MS);

  return {
    isLocked(ip: string, now = Date.now()): boolean {
      return recent(ip, now).length >= IP_MAX_FAILURES;
    },
    recordFailure(ip: string, now = Date.now()): void {
      if (now - sweptAt >= 60_000) {
        sweptAt = now;
        for (const k of byIp.keys()) if (!recent(k, now).length) byIp.delete(k);
      }
      byIp.set(ip, [...recent(ip, now), now]);
      while (all.length && now - all[0] >= ALERT_WINDOW_MS) all.shift();
      all.push(now);
      if (all.length >= ALERT_THRESHOLD && now - alertedAt >= ALERT_WINDOW_MS) {
        alertedAt = now;
        void send(`Échecs de connexion répétés : ${all.length} en 1 h sur l'admin (dernière IP ${ip})`);
      }
    },
    reset(ip: string): void {
      byIp.delete(ip);
    },
  };
}

export const loginLimiter = createLoginLimiter();
