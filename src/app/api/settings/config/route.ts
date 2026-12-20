import { NextResponse } from "next/server";
import { isAuthenticated } from "@/lib/guard";
import { saveConfig } from "@/lib/settings-db";

// POST only; the proxy rejects any POST whose Origin is not the admin origin.
export async function POST(request: Request): Promise<Response> {
  if (!(await isAuthenticated())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const b = (await request.json().catch(() => null)) as { key?: unknown; value?: unknown } | null;
  if (!b || typeof b.key !== "string" || typeof b.value !== "string") return NextResponse.json({ error: "bad request" }, { status: 400 });
  try {
    return NextResponse.json({ ok: true, actor: await saveConfig(b.key, b.value) });
  } catch (e) {
    const bad = e instanceof Error && e.message === "invalid input";
    return NextResponse.json({ error: bad ? "bad request" : "unavailable" }, { status: bad ? 400 : 503 });
  }
}
