import { getPool } from "@/lib/db";

// Read-only helpers over the admin_api views, shared by checks, digest and Overview.

export type CatalogHealth = {
  live_events: number; ended_events: number; unenriched_live: number; live_no_coords: number;
  live_no_image: number; inverted_display_times: number; newest_source_update: Date | null;
};
export type JobRun = { job: "INGESTION" | "ENRICHMENT"; status: string | null; counts: Record<string, number>; started_at: Date; finished_at?: Date | null; error?: string | null };

let health: { at: number; value: Promise<CatalogHealth> } | undefined;

// The view scans every event; several checks read it in the same tick.
export function catalogHealth(): Promise<CatalogHealth> {
  if (!health || Date.now() - health.at > 60_000) {
    const value = getPool().query(
      `select live_events::int, ended_events::int, unenriched_live::int, live_no_coords::int, live_no_image::int,
              inverted_display_times::int, newest_source_update from admin_api.catalog_health_v`,
    ).then(({ rows }) => rows[0] as CatalogHealth);
    value.catch(() => { health = undefined; });
    health = { at: Date.now(), value };
  }
  return health.value;
}

export async function lastRun(job: JobRun["job"], status?: string): Promise<JobRun | undefined> {
  const { rows } = await getPool().query(
    `select job, status, counts, started_at, finished_at, error from admin_api.job_runs_v
     where job = $1 ${status ? "and status = $2" : ""} order by started_at desc limit 1`,
    status ? [job, status] : [job],
  );
  return rows[0];
}

// Summed over 24 h: one cycle's 1/1 invalid would make the ratio flap.
export async function enrichmentWindow(): Promise<{ tried: number; invalid: number }> {
  const { rows: [r] } = await getPool().query(
    `select coalesce(sum((counts->>'tried')::int), 0)::int as tried, coalesce(sum((counts->>'invalid')::int), 0)::int as invalid
     from admin_api.job_runs_v where job = 'ENRICHMENT' and started_at > now() - interval '24 hours'`,
  );
  return r;
}

export async function runtimeConfig(key: string): Promise<string | undefined> {
  const { rows } = await getPool().query("select value from admin_api.runtime_config_v where key = $1", [key]);
  return rows[0]?.value;
}

export async function recentRuns(): Promise<JobRun[]> {
  const { rows } = await getPool().query(
    `select job, status, counts, started_at from (
       select *, row_number() over (partition by job order by started_at desc) as rn from admin_api.job_runs_v
     ) r where rn <= 7 order by job, started_at`,
  );
  return rows;
}

export async function openInboxCount(): Promise<number> {
  const { rows: [r] } = await getPool().query(
    `select (select count(*) from admin_api.feedback_v where status = 'OPEN')
          + (select count(*) from admin_api.reports_v where status = 'OPEN') as n`,
  );
  return Number(r.n);
}

export async function yesterdayCounts(parisToday: string): Promise<{ published: number; enriched: number }> {
  const { rows: [r] } = await getPool().query(
    `select coalesce(sum((counts->>'published')::int) filter (where job = 'INGESTION'), 0) as published,
            coalesce(sum((counts->>'enriched')::int) filter (where job = 'ENRICHMENT'), 0) as enriched
     from admin_api.job_runs_v where (started_at at time zone 'Europe/Paris')::date = $1::date - 1`,
    [parisToday],
  );
  return { published: Number(r.published), enriched: Number(r.enriched) };
}

export type AlertState = { check_key: string; status: string; since: Date; last_notified_at: Date | null; muted_until: Date | null };

export async function alertStates(): Promise<AlertState[]> {
  return (await getPool().query("select check_key, status, since, last_notified_at, muted_until from admin_api.alert_state_v")).rows;
}

// Critical alerts nobody muted: the badge in the navigation. "x:warn" and "event:x" rows are bookkeeping.
export const activeAlerts = (states: Pick<AlertState, "check_key" | "status" | "muted_until">[], now = Date.now()) =>
  states.filter((s) => s.status === "red" && !/:warn$|^event:/.test(s.check_key) && !(s.muted_until && new Date(s.muted_until).getTime() > now)).length;

export type NewMessage = { id: string; type: string; event_title: string | null };
export async function newMessages(kind: "report" | "feedback", since: Date): Promise<NewMessage[]> {
  const { rows } = await getPool().query(
    `select id::text, type, ${kind === "report" ? "event_title" : "null as event_title"} from admin_api.${kind === "report" ? "reports_v" : "feedback_v"}
     where created_at > $1 order by id desc limit 50`, [since]);
  return rows;
}

export async function openReportCount(): Promise<number> {
  const { rows: [r] } = await getPool().query("select count(*)::int as n from admin_api.reports_v where status = 'OPEN'");
  return r.n;
}
