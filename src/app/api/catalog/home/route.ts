import { NextResponse } from "next/server";
import { withTimeout } from "@/lib/checks";
import { isAuthenticated } from "@/lib/guard";
import { homePreview } from "@/lib/homepage";

export async function GET(): Promise<Response> {
  if (!(await isAuthenticated())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    return NextResponse.json(await withTimeout(homePreview()));
  } catch {
    return NextResponse.json({ error: "unavailable" }, { status: 503 });
  }
}
