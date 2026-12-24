import { auditText } from "@/lib/activity";
import { handle } from "@/lib/api";
import { listJournal } from "@/lib/settings-db";

export const GET = (request: Request) => handle(async () => {
  const q = new URL(request.url).searchParams, action = q.get("action") || undefined;
  if (action && action.length > 64) throw new Error("invalid action");
  const { rows, nextCursor } = await listJournal(action, q.get("cursor") || undefined);
  return { rows: rows.map((r) => ({ id: r.id, actor: r.actor, ...auditText(r) })), nextCursor };
});
