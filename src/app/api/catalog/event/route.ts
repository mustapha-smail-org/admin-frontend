import { NextResponse } from "next/server";
import { getDetail } from "@/lib/catalog-db";
import { isEventId } from "@/lib/catalog-types";
import { isAuthenticated } from "@/lib/guard";
import { publicSite } from "@/lib/site";

export async function GET(request: Request): Promise<Response> {
  if (!(await isAuthenticated())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const id = new URL(request.url).searchParams.get("id");
  if (!isEventId(id)) return NextResponse.json({ error: "bad request" }, { status: 400 });
  const site = publicSite();
  try {
    const d = await getDetail(id);
    return d ? NextResponse.json({ ...d, public_url: site && `${site}/events/${encodeURIComponent(d.slug)}` }) : NextResponse.json({ error: "not found" }, { status: 404 });
  } catch {
    return NextResponse.json({ error: "unavailable" }, { status: 503 });
  }
}
