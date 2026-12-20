import { catalogHealth, lastRun } from "@/lib/ops";
import { ageHours, fr, pct, type Check } from ".";

export const enrichmentCheck: Check = {
  key: "enrichment",
  label: "Enrichissement",
  async run() {
    const [run, health] = await Promise.all([lastRun("ENRICHMENT"), catalogHealth()]);
    if (!run) return { status: "red", value: "aucun run" };
    const tried = Number(run.counts.tried ?? 0);
    const invalid = tried ? Number(run.counts.invalid ?? 0) / tried : 0;
    const minutes = ageHours(run.finished_at ?? run.started_at) * 60;
    const ok = minutes < 30 && invalid < 0.2 && health.unenriched_live < 200;
    return {
      status: ok ? "green" : "red",
      value: `${fr(health.unenriched_live)} à enrichir`,
      detail: `dernier run il y a ${Math.floor(minutes)} min · ${pct(invalid)} invalides`,
    };
  },
};
