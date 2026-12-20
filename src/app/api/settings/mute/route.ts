import { NextResponse } from "next/server";
import { isAuthenticated } from "@/lib/guard";
import { muteAlert } from "@/lib/settings-db";

export async function POST(request: Request): Promise<Response> {
  if (!(await isAuthenticated())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const b = (await request.json().catch(() => null)) as { key?: unknown; hours?: unknown } | null;
  if (!b || typeof b.key !== "string" || (b.hours !== null && typeof b.hours !== "number")) return NextResponse.json({ error: "bad request" }, { status: 400 });
  try {
    return NextResponse.json({ ok: true, until: await muteAlert(b.key, b.hours) });
  } catch (e) {
    const bad = e instanceof Error && e.message === "invalid input";
    return NextResponse.json({ error: bad ? "bad request" : "unavailable" }, { status: bad ? 400 : 503 });
  }
}
