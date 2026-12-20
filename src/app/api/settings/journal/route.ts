import { NextResponse } from "next/server";
import { isAuthenticated } from "@/lib/guard";
import { listJournal } from "@/lib/settings-db";

export async function GET(request: Request): Promise<Response> {
  if (!(await isAuthenticated())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const q = new URL(request.url).searchParams;
  const action = q.get("action") || undefined;
  const actor = q.get("actor") || undefined;
  if ((action && action.length > 64) || (actor && actor.length > 64)) return NextResponse.json({ error: "bad request" }, { status: 400 });
  try {
    return NextResponse.json(await listJournal(action, actor, q.get("cursor") || undefined));
  } catch (e) {
    const bad = e instanceof Error && e.message === "invalid cursor";
    return NextResponse.json({ error: bad ? "bad request" : "unavailable" }, { status: bad ? 400 : 503 });
  }
}
