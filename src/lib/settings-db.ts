import { readChecks, readNotif, type NotifSettings } from "@/lib/admin-settings";
import { CHECK_DEFS, type ChecksSettings } from "@/lib/check-defs";
import { getPool } from "@/lib/db";
import { decodeCursor, encodeCursor } from "@/lib/inbox-db";
import { MUTE_HOURS, validateConfig, type ConfigRow } from "@/lib/settings-validate";

export const JOURNAL_PAGE = 50;
const DOCS = { checks: "admin.checks", notifications: "admin.notifications" } as const;
export type DocName = keyof typeof DOCS;
export const isDocName = (v: unknown): v is DocName => typeof v === "string" && Object.hasOwn(DOCS, v);

export function actor(): string {
  const a = process.env.ADMIN_USERNAME?.trim();
  if (!a) throw new Error("ADMIN_USERNAME is not set");
  return a;
}

const write = (key: string, value: string, by: string) => getPool().query("select admin_api.set_runtime_config($1, $2, $3)", [key, value, by]);

// Rows named admin.* are this app's own JSON; the settings page shows the others.
export async function listConfig(): Promise<ConfigRow[]> {
  const { rows } = await getPool().query("select key, value, type, description, updated_by, updated_at from admin_api.runtime_config_v where key not like 'admin.%' order by key");
  return rows;
}

export async function saveConfig(key: string, value: string): Promise<string> {
  const by = actor();
  const { rows } = await getPool().query("select type from admin_api.runtime_config_v where key = $1", [key]);
  const type = (rows[0] as { type?: ConfigRow["type"] } | undefined)?.type;
  if (!type || key.startsWith("admin.") || validateConfig(key, type, value)) throw new Error("invalid input");
  await write(key, value, by);
  return by;
}

export type AdminSettings = { checks: ChecksSettings; notif: NotifSettings; saved: boolean };

// saved is false while catalog-service has not added the rows (V13): defaults apply and saving is refused.
export async function loadAdminSettings(): Promise<AdminSettings> {
  const { rows } = await getPool().query("select key, value from admin_api.runtime_config_v where key = any($1)", [Object.values(DOCS)]);
  const by = new Map((rows as { key: string; value: string }[]).map((r) => [r.key, r.value]));
  return { checks: readChecks(by.get(DOCS.checks)), notif: readNotif(by.get(DOCS.notifications)), saved: by.size === 2 };
}

export async function saveAdminDoc(name: DocName, value: unknown): Promise<void> {
  const by = actor();
  const doc = name === "checks" ? readChecks(value, true) : readNotif(value, true);
  await write(DOCS[name], JSON.stringify(doc), by);
}

// hours null unmutes.
export async function muteAlert(key: string, hours: number | null): Promise<Date | null> {
  const by = actor();
  if (!CHECK_DEFS.some((c) => c.key === key) || (hours !== null && !MUTE_HOURS.includes(hours as never))) throw new Error("invalid input");
  const until = hours === null ? null : new Date(Date.now() + hours * 3_600_000);
  await getPool().query("select admin_api.mute_alert($1, $2, $3)", [key, until, by]);
  return until;
}

export type JournalRow = { id: string; at: Date; actor: string; action: string; target: string | null; title: string | null; details: Record<string, unknown> | null };
// A check that starts out green, or a "last sent" date, is bookkeeping: only a change to or from red is news.
export const SHOWN_AUDIT = "(a.action <> 'set_alert_state' or 'red' in (a.details->>'from', a.details->>'to'))";

export async function listJournal(action?: string, cursor?: string): Promise<{ rows: JournalRow[]; nextCursor?: string }> {
  const before = cursor === undefined ? undefined : decodeCursor(cursor);
  if (cursor !== undefined && before === undefined) throw new Error("invalid cursor");
  const { rows } = await getPool().query(
    `select a.id::text, a.at, a.actor, a.action, a.target, e.title, a.details from admin_api.audit_log_v a
     left join admin_api.events_v e on e.id = a.target and a.action in ('set_event_hidden', 'set_event_pin', 'request_reenrich')
     where ($1::text is null or a.action = $1) and ($2::bigint is null or a.id < $2::bigint) and ${SHOWN_AUDIT}
     order by a.id desc limit ${JOURNAL_PAGE + 1}`,
    [action ?? null, before ?? null],
  );
  const page = rows.slice(0, JOURNAL_PAGE);
  return { rows: page, nextCursor: rows.length > JOURNAL_PAGE ? encodeCursor(page[page.length - 1].id) : undefined };
}
