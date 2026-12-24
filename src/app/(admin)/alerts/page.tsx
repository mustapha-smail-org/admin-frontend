import { auditText } from "@/lib/activity";
import { decisions } from "@/lib/alerting";
import type { Reading } from "@/lib/check-defs";
import { latestTick, ticks } from "@/lib/check-history";
import { runAllChecks, withTimeout } from "@/lib/checks";
import { alertStates } from "@/lib/ops";
import { listJournal, loadAdminSettings } from "@/lib/settings-db";
import { AlertsScreen, type HistoryRow } from "./AlertsScreen";

export const dynamic = "force-dynamic";

// Alert changes from the audit log, for what happened before this process started.
async function history(): Promise<HistoryRow[]> {
  const live = decisions().map((d, i): HistoryRow => ({ id: `d${d.at}-${i}`, at: d.at, text: d.label, tone: d.level, outcome: d.outcome }));
  const oldest = live.at(-1)?.at ?? Infinity;
  const { rows } = await listJournal("set_alert_state");
  const past = rows.filter((r) => new Date(r.at).getTime() < oldest).map((r): HistoryRow => ({ id: r.id, at: new Date(r.at).getTime(), text: auditText(r).text, tone: auditText(r).tone === "bad" ? (r.target?.includes(":") ? "warn" : "crit") : "ok" }));
  return [...live, ...past].slice(0, 100);
}

export default async function AlertsPage() {
  const [settings, states, readings, log] = await Promise.all([
    withTimeout(loadAdminSettings()), withTimeout(alertStates()), latestTick()?.readings ?? runAllChecks(), withTimeout(history()).catch(() => undefined),
  ]);
  const past: Record<string, Reading[]> = {};
  for (const t of ticks()) for (const [key, { values, fail, unknown }] of Object.entries(t.readings)) (past[key] ??= []).push({ values, fail, unknown });
  const now = new Date();
  const mutedUntil = Object.fromEntries(states.flatMap((s) => (s.muted_until && new Date(s.muted_until) > now ? [[s.check_key, new Date(s.muted_until).toISOString()]] : [])));
  return <AlertsScreen settings={settings} readings={readings} past={past} mutedUntil={mutedUntil} history={log} />;
}
