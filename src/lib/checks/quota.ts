import type { Reading } from "@/lib/check-defs";
import { lastRun, runtimeConfig, type JobRun } from "@/lib/ops";
import { fr, percent, type Check } from "./shared";

const pacificDay = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" });
// The counter resets at Pacific midnight; an older run says nothing about today.
const today = (run: JobRun) => pacificDay(new Date(run.started_at)) === pacificDay(new Date());

export function quotaExhausted(run: JobRun): boolean {
  const left = run.counts.calls_left_today;
  const err = run.error ?? "";
  return today(run) && ((left != null && Number(left) <= 0) || (err.includes("RESOURCE_EXHAUSTED") && err.includes("PerDay")));
}

export const quotaCheck: Check = {
  key: "quota",
  async run(): Promise<Reading> {
    const [run, budgetValue] = await Promise.all([lastRun("ENRICHMENT"), runtimeConfig("enrichment.daily-budget")]);
    const budget = Number(budgetValue) > 0 ? Number(budgetValue) : 400;
    const left = run?.counts.calls_left_today;
    if (!run || left == null) return { values: {}, unknown: "indisponible" };
    const used = today(run) ? budget - Number(left) : 0;
    return { values: { used: quotaExhausted(run) ? 100 : percent(used, budget) }, detail: `${fr(used)} appels sur ${fr(budget)}` };
  },
};
