import { lastRun } from "@/lib/ops";
import { ageHours, fr, type Check } from ".";

export const importCheck: Check = {
  key: "import",
  label: "Import",
  async run() {
    const run = await lastRun("INGESTION", "SUCCESS");
    if (!run) return { status: "red", value: "aucun import réussi" };
    const published = Number(run.counts.published ?? 0);
    const age = ageHours(run.finished_at ?? run.started_at);
    return {
      status: age < 26 && published > 0 ? "green" : "red",
      value: `${fr(published)} publiés`,
      detail: `dernier succès il y a ${Math.floor(age)} h`,
    };
  },
};
