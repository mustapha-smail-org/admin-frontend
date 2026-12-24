import { getPool } from "@/lib/db";
import { isEventId, isTab, type CatalogCounts, type CatalogDetail, type CatalogRow, type Tab } from "@/lib/catalog-types";

export const PAGE_SIZE = 50;
const MAX_NOTE = 2000;
const MAX_PIN_MS = 90 * 86_400_000;

export const PROBLEMS = "live AND NOT hidden AND (inverted_times OR NOT has_coords OR NOT has_image OR enrichment_failures >= 2)";
// Fixed SQL fragments; user input never reaches the SQL text.
const WHERE: Record<Tab, string> = {
  problems: PROBLEMS,
  unenriched: "live AND enrichment_status <> 'ENRICHED'",
  pinned: "pinned_until > now()",
  hidden: "hidden",
  all: "true",
};

function actor(): string {
  const a = process.env.ADMIN_USERNAME?.trim();
  if (!a) throw new Error("ADMIN_USERNAME is not set");
  return a;
}

export const escapeLike = (s: string) => s.replace(/[\\%_]/g, "\\$&");
export const encodeCursor = (id: string) => Buffer.from(`v1:${id}`).toString("base64url");
export function decodeCursor(cursor: string): string | undefined {
  const s = Buffer.from(cursor, "base64url").toString();
  return s.startsWith("v1:") && isEventId(s.slice(3)) ? s.slice(3) : undefined;
}

export async function listCatalog(tab: Tab, search?: string, cursor?: string): Promise<{ rows: CatalogRow[]; nextCursor?: string }> {
  const q = search?.trim();
  if (!isTab(tab) || (q !== undefined && q !== "" && q.length < 2)) throw new Error("invalid input");
  const after = cursor === undefined ? undefined : decodeCursor(cursor);
  if (cursor !== undefined && after === undefined) throw new Error("invalid cursor");
  const { rows } = await getPool().query(
    `select id, title, venue_name, start_date, end_date, live, inverted_times, has_coords, has_image,
            enrichment_status, hidden, pinned_until, override_note, enrichment_failures, norm_categories, rank_score, image_url
     from admin_api.events_v
     where ${WHERE[tab]} and ($1::text is null or title ilike $1 or venue_name ilike $1) and ($2::text is null or id > $2)
     order by id limit ${PAGE_SIZE + 1}`,
    [q ? `%${escapeLike(q)}%` : null, after ?? null],
  );
  const page = rows.slice(0, PAGE_SIZE);
  return { rows: page, nextCursor: rows.length > PAGE_SIZE ? encodeCursor(page[page.length - 1].id) : undefined };
}

export async function countTabs(): Promise<CatalogCounts> {
  const { rows } = await getPool().query(
    `select ${Object.entries(WHERE).map(([k, w]) => `count(*) filter (where ${w}) as ${k}`).join(", ")} from admin_api.events_v`,
  );
  return Object.fromEntries(Object.keys(WHERE).map((k) => [k, Number(rows[0][k])])) as CatalogCounts;
}

export async function getDetail(id: string): Promise<CatalogDetail | undefined> {
  if (!isEventId(id)) throw new Error("invalid input");
  const pool = getPool();
  const [ev, log] = await Promise.all([
    pool.query("select * from admin_api.events_v where id = $1", [id]),
    pool.query(
      `select id::text, at, actor, action, details from admin_api.audit_log_v
       where target = $1 and action in ('set_event_hidden', 'set_event_pin', 'request_reenrich') order by id desc limit 50`,
      [id],
    ),
  ]);
  return ev.rows[0] && { ...ev.rows[0], history: log.rows };
}

// Hiding needs a note; unhiding does not.
export async function setHidden(id: string, hidden: boolean, note?: string): Promise<void> {
  const by = actor();
  const n = note?.trim() || null;
  if (!isEventId(id) || typeof hidden !== "boolean" || (hidden && !n) || (n && n.length > MAX_NOTE)) throw new Error("invalid input");
  await getPool().query("select admin_api.set_event_hidden($1, $2, $3, $4)", [id, hidden, by, hidden ? n : null]);
}

// until null unpins; otherwise ISO date in the future, at most 90 days ahead.
export async function setPin(id: string, until: string | null): Promise<void> {
  const by = actor();
  const t = until === null ? null : Date.parse(until);
  if (!isEventId(id) || (t !== null && (!Number.isFinite(t) || t <= Date.now() || t > Date.now() + MAX_PIN_MS))) throw new Error("invalid input");
  await getPool().query("select admin_api.set_event_pin($1, $2, $3)", [id, t === null ? null : new Date(t).toISOString(), by]);
}

export async function requestReenrich(id: string): Promise<void> {
  const by = actor();
  if (!isEventId(id)) throw new Error("invalid input");
  await getPool().query("select admin_api.request_reenrich($1, $2)", [id, by]);
}
