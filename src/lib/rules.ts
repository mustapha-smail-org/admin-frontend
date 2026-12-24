import type { Rule, RuleMetric } from "@/lib/admin-settings";
import { isChange } from "@/lib/admin-settings";
import type { Readings } from "@/lib/checks";
import { getGaSummary } from "@/lib/ga";
import { endedPagesWithImpressions, getGscSummary } from "@/lib/gsc";
import { openReportCount } from "@/lib/ops";
import { addDays, GSC_DELAY, paris, type Sample } from "@/lib/range";

// base: mean of the 7 days before, for "baisse de" and "monte de".
export type Measure = { value: number; base?: number };

const lastDay = (series: Sample[]): Measure => {
  const v = series.map((s) => s.value), before = v.slice(0, -1);
  return { value: v[v.length - 1] ?? 0, base: before.length ? before.reduce((a, b) => a + b, 0) / before.length : undefined };
};

// Daily figures use the last complete day, so a morning never looks like a drop.
export async function measure(metric: RuleMetric, readings: Readings): Promise<Measure | undefined> {
  const today = paris().date;
  const ending = (day: string, n: number) => ({ from: addDays(day, 1 - n), to: day });
  switch (metric) {
    case "visitors": return lastDay((await getGaSummary(ending(addDays(today, -1), 8))).value.series);
    case "clicks": return lastDay((await getGscSummary(ending(addDays(today, -GSC_DELAY), 8))).value.series);
    case "endedClicks": return { value: (await endedPagesWithImpressions(ending(addDays(today, -GSC_DELAY), 28))).reduce((s, p) => s + p.clicks, 0) };
    case "reports": return { value: await openReportCount() };
    case "live": {
      const live = readings.freshness?.values.live;
      return live === undefined ? undefined : { value: live };
    }
  }
}

export function triggered(rule: Rule, m: Measure): boolean {
  if (!isChange(rule.op)) return rule.op === "above" ? m.value > rule.value : m.value < rule.value;
  if (!m.base) return false;
  const change = ((m.value - m.base) / m.base) * 100;
  return rule.op === "drop" ? change < -rule.value : change > rule.value;
}
