import { checkDef } from "@/lib/check-defs";
import { getPool } from "@/lib/db";
import { SHOWN_AUDIT, type JournalRow } from "@/lib/settings-db";

export type Activity = { at: Date; text: string; tone: "good" | "bad" | "info" | "you" };
type AuditRow = Omit<JournalRow, "id">;
type RunRow = { started_at: Date; job: string; status: string | null; counts: Record<string, number> | null };

const STATUS: Record<string, string> = { OPEN: "ouvert", IN_REVIEW: "en cours", RESOLVED: "résolu", DISMISSED: "écarté" };
const checkLabel = (key: string | null) => {
  if (key?.startsWith("rule:")) return "Alerte perso";
  return checkDef((key ?? "").replace(/:warn$/, ""))?.label ?? key ?? "";
};
const DOC: Record<string, string> = {
  "admin.checks": "Seuils des contrôles modifiés", "admin.notifications": "Réglages des notifications modifiés", "admin.sessions-valid-after": "Tous les appareils déconnectés",
};
function alertText(target: string | null, to: unknown): string {
  if (to !== "red") return `${checkLabel(target)} : retour à la normale`;
  return `${checkLabel(target)} : ${target?.endsWith(":warn") ? "à surveiller" : target?.startsWith("rule:") ? "déclenchée" : "critique"}`;
}

export function auditText(r: AuditRow): Activity {
  const d = r.details ?? {}, name = r.title ?? r.target ?? "";
  switch (r.action) {
    case "set_event_hidden": return { at: r.at, tone: "you", text: d.hidden ? `Masqué « ${name} »${d.note ? ` : ${d.note}` : ""}` : `Remis en ligne « ${name} »` };
    case "set_event_pin": return { at: r.at, tone: "you", text: d.until ? `Épinglé « ${name} »` : `Désépinglé « ${name} »` };
    case "request_reenrich": return { at: r.at, tone: "you", text: `Ré-enrichissement demandé pour « ${name} »` };
    case "set_runtime_config": return { at: r.at, tone: "you", text: DOC[r.target ?? ""] ?? `Réglage ${r.target} : ${d.from} → ${d.to}` };
    case "mute_alert": return { at: r.at, tone: "you", text: d.until ? `Alerte ${checkLabel(r.target)} coupée` : `Alerte ${checkLabel(r.target)} réactivée` };
    case "set_alert_state": return { at: r.at, tone: d.to === "red" ? "bad" : "good", text: alertText(r.target, d.to) };
    case "set_feedback_status": return { at: r.at, tone: "you", text: `Avis #${r.target} : ${STATUS[String(d.status)] ?? d.status}` };
    case "set_report_status": return { at: r.at, tone: "you", text: `Signalement #${r.target} : ${STATUS[String(d.status)] ?? d.status}` };
    default: return { at: r.at, tone: "info", text: `${r.action} ${r.target ?? ""}`.trim() };
  }
}

export function runText(r: RunRow): Activity {
  const c = r.counts ?? {};
  if (r.status === "FAILED") return { at: r.started_at, tone: "bad", text: r.job === "INGESTION" ? "Import paris.fr en échec" : "Enrichissement en échec" };
  return r.job === "INGESTION"
    ? { at: r.started_at, tone: "good", text: `Import paris.fr : ${c.published ?? 0} publiés` }
    : { at: r.started_at, tone: "good", text: `Enrichissement : ${c.enriched ?? 0} traités` };
}

// Admin actions, alert changes and job runs, newest first. Empty enrichment runs are noise.
export async function recentActivity(limit = 8): Promise<Activity[]> {
  const pool = getPool();
  const [audit, runs] = await Promise.all([
    pool.query(
      `select a.at, a.actor, a.action, a.target, e.title, a.details from admin_api.audit_log_v a
       left join admin_api.events_v e on e.id = a.target and a.action in ('set_event_hidden', 'set_event_pin', 'request_reenrich')
       where ${SHOWN_AUDIT}
       order by a.id desc limit $1`, [limit]),
    pool.query(
      `select started_at, job, status, counts from admin_api.job_runs_v
       where job = 'INGESTION' or status = 'FAILED' or coalesce((counts->>'enriched')::int, 0) > 0
       order by started_at desc limit $1`, [limit]),
  ]);
  return [...(audit.rows as AuditRow[]).map(auditText), ...(runs.rows as RunRow[]).map(runText)]
    .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
    .slice(0, limit);
}
