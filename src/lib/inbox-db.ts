import { getPool } from "@/lib/db";
import { isId, isStatus, isType, type InboxRow, type Kind, type Status } from "@/lib/inbox-types";

export const PAGE_SIZE = 50;
const MAX_NOTE = 2000;

// Identifiers come from this table only; user input never reaches the SQL text.
const SOURCE: Record<Kind, { view: string; fn: string; extra: string }> = {
  feedback: { view: "admin_api.feedback_v", fn: "admin_api.set_feedback_status", extra: "" },
  report: { view: "admin_api.reports_v", fn: "admin_api.set_report_status", extra: ", event_id, event_slug, event_title" },
};

export type InboxItem = InboxRow & { message: string; email: string | null; internal_note: string | null; processed_at: Date | null };

// Opaque keyset cursor over the id (descending); decoded strictly, then bound as a parameter.
export const encodeCursor = (id: string) => Buffer.from(`v1:${id}`).toString("base64url");
export function decodeCursor(cursor: string): string | undefined {
  const m = /^v1:([0-9]{1,18})$/.exec(Buffer.from(cursor, "base64url").toString());
  return m?.[1];
}

export async function listInbox(kind: Kind, status?: Status, cursor?: string, type?: string): Promise<{ rows: InboxRow[]; nextCursor?: string }> {
  if (type !== undefined && !isType(kind, type)) throw new Error("invalid type");
  const before = cursor === undefined ? undefined : decodeCursor(cursor);
  if (cursor !== undefined && before === undefined) throw new Error("invalid cursor");
  const s = SOURCE[kind];
  // No email in list rows (PII); the message is cut to an excerpt.
  const { rows } = await getPool().query(
    `select id::text, type, status, left(message, 160) as excerpt, created_at${s.extra} from ${s.view}
     where ($1::text is null or status = $1) and ($2::bigint is null or id < $2::bigint) and ($3::text is null or type = $3)
     order by id desc limit ${PAGE_SIZE + 1}`,
    [status ?? null, before ?? null, type ?? null],
  );
  const page = rows.slice(0, PAGE_SIZE);
  return { rows: page, nextCursor: rows.length > PAGE_SIZE ? encodeCursor(page[page.length - 1].id) : undefined };
}

export async function getItem(kind: Kind, id: string): Promise<InboxItem | undefined> {
  const s = SOURCE[kind];
  const { rows } = await getPool().query(
    `select id::text, type, status, message, message as excerpt, email, internal_note, processed_at, created_at${s.extra}
     from ${s.view} where id = $1::bigint`,
    [id],
  );
  return rows[0];
}

export async function setStatus(kind: Kind, id: string, status: Status, note?: string): Promise<void> {
  const actor = process.env.ADMIN_USERNAME?.trim();
  if (!actor) throw new Error("ADMIN_USERNAME is not set");
  if (!isId(id) || !isStatus(status) || (note !== undefined && note.length > MAX_NOTE)) throw new Error("invalid input");
  await getPool().query(`select ${SOURCE[kind].fn}($1::bigint, $2, $3, $4)`, [id, status, actor, note?.trim() || null]);
}
