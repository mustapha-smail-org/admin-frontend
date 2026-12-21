import { importCheck } from "./import";
import { enrichmentCheck } from "./enrichment";
import { quotaCheck } from "./quota";
import { freshnessCheck } from "./freshness";
import { dataQualityCheck } from "./dataQuality";
import { mapTilesCheck } from "./mapTiles";
import { sitemapCheck } from "./sitemap";
import { publicApiCheck } from "./publicApi";
import { databaseCheck } from "./database";
import { serverCheck } from "./server";

export type Status = "green" | "red" | "unknown";
export type Outcome = { status: Status; value: string; detail?: string };
// rule: when the check is green, in plain words for the Overview.
export type Check = { key: string; label: string; rule?: string; run(): Promise<Outcome> };
export type CheckResult = Outcome & { key: string; label: string; rule?: string };

export const CHECKS: Check[] = [
  importCheck, enrichmentCheck, quotaCheck, freshnessCheck, dataQualityCheck, mapTilesCheck, sitemapCheck, publicApiCheck, databaseCheck, serverCheck,
];

export const HOUR = 3_600_000;

export function withTimeout<T>(p: Promise<T>, ms = 5_000): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new DOMException("check timed out", "TimeoutError")), ms);
  });
  return Promise.race([p, timeout]).finally(() => clearTimeout(timer));
}

// A failing or slow source is "unknown", never red: only a real reading can alert.
export function runAllChecks(checks: Check[] = CHECKS): Promise<CheckResult[]> {
  return Promise.all(checks.map(async ({ key, label, rule, run }) => {
    try {
      return { key, label, rule, ...(await withTimeout(run())) };
    } catch (err) {
      console.error(`check ${key}: ${err instanceof Error ? err.name : "error"}`);
      return { key, label, rule, status: "unknown" as const, value: "indisponible" };
    }
  }));
}

export const ageHours = (at: Date | string) => (Date.now() - new Date(at).getTime()) / HOUR;
export const pct = (n: number) => `${(n * 100).toFixed(1)} %`;
export const fr = (n: number) => n.toLocaleString("fr-FR");
