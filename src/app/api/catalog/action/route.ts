import { NextResponse } from "next/server";
import { requestReenrich, setHidden, setPin } from "@/lib/catalog-db";
import { isAuthenticated } from "@/lib/guard";

// POST only; the proxy rejects any POST whose Origin is not the admin origin.
export async function POST(request: Request): Promise<Response> {
  if (!(await isAuthenticated())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const b = (await request.json().catch(() => null)) as { id?: unknown; action?: unknown; note?: unknown; until?: unknown } | null;
  if (!b || typeof b.id !== "string" || (b.note !== undefined && typeof b.note !== "string") || (b.until !== undefined && typeof b.until !== "string")) {
    return NextResponse.json({ error: "bad request" }, { status: 400 });
  }
  try {
    if (b.action === "hide") await setHidden(b.id, true, b.note as string | undefined);
    else if (b.action === "unhide") await setHidden(b.id, false);
    else if (b.action === "pin" && b.until) await setPin(b.id, b.until);
    else if (b.action === "unpin") await setPin(b.id, null);
    else if (b.action === "reenrich") await requestReenrich(b.id);
    else return NextResponse.json({ error: "bad request" }, { status: 400 });
    return NextResponse.json({ ok: true });
  } catch (e) {
    if ((e as { code?: string }).code === "P0002") return NextResponse.json({ error: "not found" }, { status: 404 });
    const bad = e instanceof Error && e.message === "invalid input";
    return NextResponse.json({ error: bad ? "bad request" : "unavailable" }, { status: bad ? 400 : 503 });
  }
}
