import { lastRun } from "@/lib/ops";
import type { Check } from ".";

export const DAILY_BUDGET = 400;
const pacificDay = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" });

export const quotaCheck: Check = {
  key: "quota",
  label: "Quota Gemini",
  async run() {
    const run = await lastRun("ENRICHMENT");
    const left = run?.counts.calls_left_today;
    if (left == null) return { status: "unknown", value: "indisponible" };
    // The counter resets at Pacific midnight; an older run says nothing about today.
    const used = pacificDay(new Date(run!.started_at)) === pacificDay(new Date()) ? DAILY_BUDGET - Number(left) : 0;
    return { status: used < 0.9 * DAILY_BUDGET ? "green" : "red", value: `${used}/${DAILY_BUDGET}` };
  },
};
