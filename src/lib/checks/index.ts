import { CHECK_DEFS, judge, type ChecksSettings, type Judged, type Reading } from "@/lib/check-defs";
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
import type { Check } from "./shared";

export type Readings = Record<string, Reading>;

export const CHECKS: Check[] = [
  publicApiCheck, mapTilesCheck, sitemapCheck, importCheck, enrichmentCheck, quotaCheck, freshnessCheck, dataQualityCheck, databaseCheck, serverCheck,
];

const CHECK_TIMEOUT = 12_000; // above the 10 s site probe, so a slow answer is measured, not lost

export function withTimeout<T>(p: Promise<T>, ms = 5_000): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new DOMException("check timed out", "TimeoutError")), ms);
  });
  return Promise.race([p, timeout]).finally(() => clearTimeout(timer));
}

// A failing or slow source is "unknown", never critical: only a real reading can alert.
export async function runAllChecks(checks: Check[] = CHECKS): Promise<Readings> {
  return Object.fromEntries(await Promise.all(checks.map(async ({ key, run }) => {
    try {
      return [key, await withTimeout(run(), CHECK_TIMEOUT)];
    } catch (err) {
      console.error(`check ${key}: ${err instanceof Error ? err.name : "error"}`);
      return [key, { values: {}, unknown: "indisponible" }];
    }
  })));
}

export const judgeAll = (readings: Readings, s: ChecksSettings): Judged[] =>
  CHECK_DEFS.filter((d) => d.key in readings).map((d) => judge(d, readings[d.key], s));
