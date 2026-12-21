import { lastRun, runtimeConfig, type JobRun } from "@/lib/ops";
import type { Check } from ".";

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
  label: "Quota Gemini",
  rule: "moins de 90 % du budget quotidien utilisé",
  async run() {
    const [run, budgetValue] = await Promise.all([lastRun("ENRICHMENT"), runtimeConfig("enrichment.daily-budget")]);
    const budget = Number(budgetValue) > 0 ? Number(budgetValue) : 400;
    const left = run?.counts.calls_left_today;
    if (!run || left == null) return { status: "unknown", value: "indisponible" };
    const used = today(run) ? budget - Number(left) : 0;
    if (quotaExhausted(run)) return { status: "red", value: `${used}/${budget}`, detail: "quota du jour épuisé" };
    return { status: used < 0.9 * budget ? "green" : "red", value: `${used}/${budget}` };
  },
};
