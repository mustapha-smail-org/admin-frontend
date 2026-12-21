import { catalogHealth, enrichmentWindow, lastRun, runtimeConfig } from "@/lib/ops";
import { ageHours, fr, pct, type Check } from ".";
import { quotaExhausted } from "./quota";

export const enrichmentCheck: Check = {
  key: "enrichment",
  label: "Enrichissement",
  rule: "dernier passage il y a moins de 30 min, moins de 20 % d’invalides sur 24 h, moins de 200 événements en attente",
  async run() {
    const [paused, run, health, last24h] = await Promise.all([
      runtimeConfig("enrichment.soft-paused"), lastRun("ENRICHMENT"), catalogHealth(), enrichmentWindow(),
    ]);
    // Planned pauses are not incidents; the quota card owns exhaustion.
    if (paused === "true") return { status: "unknown", value: "en pause" };
    if (run && quotaExhausted(run)) return { status: "unknown", value: "quota épuisé" };
    if (!run) return { status: "red", value: "aucun run" };
    const invalid = last24h.tried >= 10 ? last24h.invalid / last24h.tried : 0;
    const minutes = ageHours(run.finished_at ?? run.started_at) * 60;
    const ok = minutes < 30 && invalid < 0.2 && health.unenriched_live < 200;
    return {
      status: ok ? "green" : "red",
      value: `${fr(health.unenriched_live)} à enrichir`,
      detail: `dernier run il y a ${Math.floor(minutes)} min · ${pct(invalid)} invalides sur 24 h`,
    };
  },
};
