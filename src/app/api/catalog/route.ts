import { NextResponse } from "next/server";
import { countTabs, listCatalog } from "@/lib/catalog-db";
import { isTab } from "@/lib/catalog-types";
import { isAuthenticated } from "@/lib/guard";

export async function GET(request: Request): Promise<Response> {
  if (!(await isAuthenticated())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const q = new URL(request.url).searchParams;
  const tab = q.get("tab");
  if (!isTab(tab)) return NextResponse.json({ error: "bad request" }, { status: 400 });
  const cursor = q.get("cursor") || undefined;
  try {
    const page = await listCatalog(tab, q.get("q") || undefined, cursor);
    return NextResponse.json(cursor ? page : { ...page, counts: await countTabs() });
  } catch (e) {
    const bad = e instanceof Error && /^invalid/.test(e.message);
    return NextResponse.json({ error: bad ? "bad request" : "unavailable" }, { status: bad ? 400 : 503 });
  }
}
