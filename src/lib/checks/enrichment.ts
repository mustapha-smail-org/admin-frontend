import type { Reading } from "@/lib/check-defs";
import { catalogHealth, enrichmentWindow, lastRun, runtimeConfig } from "@/lib/ops";
import { ageHours, percent, type Check } from "./shared";
import { quotaExhausted } from "./quota";

// "PT5M", "PT1H30M", "P1D" to minutes; the settings page refuses any other form.
export function isoMinutes(v: string | undefined): number {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:([\d.]+)S)?)?$/.exec(v ?? "");
  if (!m) return 0;
  const [d, h, min, s] = m.slice(1).map((x) => Number(x ?? 0));
  return d * 1440 + h * 60 + min + s / 60;
}

export const enrichmentCheck: Check = {
  key: "enrichment",
  async run(): Promise<Reading> {
    const [paused, interval, run, health, last24h] = await Promise.all([
      runtimeConfig("enrichment.soft-paused"), runtimeConfig("enrichment.interval"), lastRun("ENRICHMENT"), catalogHealth(), enrichmentWindow(),
    ]);
    // Planned pauses are not incidents; the quota check owns exhaustion.
    if (paused === "true") return { values: {}, unknown: "en pause" };
    if (run && quotaExhausted(run)) return { values: {}, unknown: "quota épuisé" };
    if (!run) return { values: {}, fail: "aucun passage" };
    const minutes = Math.floor(ageHours(run.finished_at ?? run.started_at) * 60);
    return {
      values: { pending: health.unenriched_live, invalid: last24h.tried >= 10 ? percent(last24h.invalid, last24h.tried) : 0 },
      fail: minutes >= Math.max(30, 2 * isoMinutes(interval)) ? `arrêté depuis ${minutes} min` : undefined,
      detail: `dernier passage il y a ${minutes} min`,
    };
  },
};
