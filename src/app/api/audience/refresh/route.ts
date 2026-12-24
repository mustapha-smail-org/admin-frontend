import { NextResponse } from "next/server";
import { isSource, refreshAllowed } from "@/lib/audience-cache";
import { getGaSummary } from "@/lib/ga";
import { isAuthenticated } from "@/lib/guard";
import { getGscSummary } from "@/lib/gsc";
import { paris, parseRange, published } from "@/lib/range";

// POST only; the proxy rejects any POST whose Origin is not the admin origin.
export async function POST(request: Request): Promise<Response> {
  if (!(await isAuthenticated())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const b = (await request.json().catch(() => null)) as { source?: unknown; p?: unknown; from?: unknown; to?: unknown } | null;
  if (!b || !isSource(b.source)) return NextResponse.json({ error: "bad request" }, { status: 400 });
  if (!refreshAllowed(b.source)) return NextResponse.json({ error: "throttled" }, { status: 429 });
  // Reload now so a failure is reported instead of silently serving the old data.
  const today = paris().date, range = parseRange(b, today), gsc = published(range, today);
  if (b.source === "gsc" && !gsc) return NextResponse.json({ ok: true }); // nothing published yet for these days
  const r = await (b.source === "ga" ? getGaSummary(range) : getGscSummary(gsc!)).catch(() => undefined);
  if (!r || r.stale) return NextResponse.json({ error: "reload failed" }, { status: 502 });
  return NextResponse.json({ ok: true });
}
