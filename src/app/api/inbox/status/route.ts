import { NextResponse } from "next/server";
import { isAuthenticated } from "@/lib/guard";
import { setStatus } from "@/lib/inbox-db";
import { isId, isKind, isStatus } from "@/lib/inbox-types";

// POST only; the proxy rejects any POST whose Origin is not the admin origin.
export async function POST(request: Request): Promise<Response> {
  if (!(await isAuthenticated())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const b = (await request.json().catch(() => null)) as { kind?: unknown; id?: unknown; status?: unknown; note?: unknown } | null;
  if (!b || !isKind(b.kind) || !isId(b.id) || !isStatus(b.status) || (b.note !== undefined && typeof b.note !== "string")) {
    return NextResponse.json({ error: "bad request" }, { status: 400 });
  }
  try {
    await setStatus(b.kind, b.id, b.status, b.note);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "unavailable" }, { status: 503 });
  }
}
