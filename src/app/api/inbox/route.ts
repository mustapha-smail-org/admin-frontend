import { NextResponse } from "next/server";
import { isAuthenticated } from "@/lib/guard";
import { listInbox } from "@/lib/inbox-db";
import { isKind, isStatus, isType } from "@/lib/inbox-types";

export async function GET(request: Request): Promise<Response> {
  if (!(await isAuthenticated())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const q = new URL(request.url).searchParams;
  const kind = q.get("kind");
  const status = q.get("status") || undefined;
  const type = q.get("type") || undefined;
  if (!isKind(kind) || (status !== undefined && !isStatus(status)) || (type !== undefined && !isType(kind, type))) return NextResponse.json({ error: "bad request" }, { status: 400 });
  try {
    return NextResponse.json(await listInbox(kind, status, q.get("cursor") || undefined, type));
  } catch (e) {
    const bad = e instanceof Error && e.message === "invalid cursor";
    return NextResponse.json({ error: bad ? "bad request" : "unavailable" }, { status: bad ? 400 : 503 });
  }
}
