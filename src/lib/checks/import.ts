import type { Reading } from "@/lib/check-defs";
import { lastRun } from "@/lib/ops";
import { ageHours, fr, type Check } from "./shared";

export const importCheck: Check = {
  key: "import",
  async run(): Promise<Reading> {
    const run = await lastRun("INGESTION", "SUCCESS");
    if (!run) return { values: {}, fail: "aucun import réussi" };
    const published = Number(run.counts.published ?? 0);
    return {
      values: { age: Math.floor(ageHours(run.finished_at ?? run.started_at)) },
      fail: published > 0 ? undefined : "0 événement publié",
      detail: `${fr(published)} publiés`,
    };
  },
};
