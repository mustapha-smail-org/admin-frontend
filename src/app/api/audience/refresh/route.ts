import { NextResponse } from "next/server";
import { isSource, refreshAllowed } from "@/lib/audience-cache";
import { isAuthenticated } from "@/lib/guard";

// POST only; the proxy rejects any POST whose Origin is not the admin origin.
export async function POST(request: Request): Promise<Response> {
  if (!(await isAuthenticated())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const b = (await request.json().catch(() => null)) as { source?: unknown } | null;
  if (!b || !isSource(b.source)) return NextResponse.json({ error: "bad request" }, { status: 400 });
  if (!refreshAllowed(b.source)) return NextResponse.json({ error: "throttled" }, { status: 429 });
  return NextResponse.json({ ok: true });
}
