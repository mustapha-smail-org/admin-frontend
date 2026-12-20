import { CHECKS } from "@/lib/checks";
import { getPool } from "@/lib/db";
import { decodeCursor, encodeCursor } from "@/lib/inbox-db";
import { MUTE_HOURS, validateConfig, type AlertRow, type AuditRow, type ConfigRow } from "@/lib/settings-validate";

export const JOURNAL_PAGE = 50;

function actor(): string {
  const a = process.env.ADMIN_USERNAME?.trim();
  if (!a) throw new Error("ADMIN_USERNAME is not set");
  return a;
}

export async function listConfig(): Promise<ConfigRow[]> {
  const { rows } = await getPool().query("select key, value, type, description, updated_by, updated_at from admin_api.runtime_config_v order by key");
  return rows;
}

export async function saveConfig(key: string, value: string): Promise<string> {
  const by = actor();
  const { rows } = await getPool().query("select type from admin_api.runtime_config_v where key = $1", [key]);
  const type = (rows[0] as { type?: ConfigRow["type"] } | undefined)?.type;
  if (!type || validateConfig(key, type, value)) throw new Error("invalid input");
  await getPool().query("select admin_api.set_runtime_config($1, $2, $3)", [key, value, by]);
  return by;
}

export async function listAlerts(): Promise<AlertRow[]> {
  const { rows } = await getPool().query("select check_key, status, since, muted_until from admin_api.alert_state_v where check_key <> 'daily-digest' order by check_key");
  return rows;
}

// hours null unmutes.
export async function muteAlert(key: string, hours: number | null): Promise<Date | null> {
  const by = actor();
  if (!CHECKS.some((c) => c.key === key) || (hours !== null && !MUTE_HOURS.includes(hours as never))) throw new Error("invalid input");
  const until = hours === null ? null : new Date(Date.now() + hours * 3_600_000);
  await getPool().query("select admin_api.mute_alert($1, $2, $3)", [key, until, by]);
  return until;
}

export async function listJournal(action?: string, by?: string, cursor?: string): Promise<{ rows: AuditRow[]; nextCursor?: string }> {
  const before = cursor === undefined ? undefined : decodeCursor(cursor);
  if (cursor !== undefined && before === undefined) throw new Error("invalid cursor");
  const { rows } = await getPool().query(
    `select id::text, at, actor, action, target, details from admin_api.audit_log_v
     where ($1::text is null or action = $1) and ($2::text is null or actor = $2) and ($3::bigint is null or id < $3::bigint)
     order by id desc limit ${JOURNAL_PAGE + 1}`,
    [action ?? null, by ?? null, before ?? null],
  );
  const page = rows.slice(0, JOURNAL_PAGE);
  return { rows: page, nextCursor: rows.length > JOURNAL_PAGE ? encodeCursor(page[page.length - 1].id) : undefined };
}
