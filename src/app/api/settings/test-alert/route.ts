import { NextResponse } from "next/server";
import { isAuthenticated } from "@/lib/guard";
import { notify } from "@/lib/telegram";

export async function POST(): Promise<Response> {
  if (!(await isAuthenticated())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const ok = await notify(`Alerte de test depuis le back office Paname Spot. ${process.env.ADMIN_ORIGIN ?? "https://admin.panamespot.fr"}`);
  return NextResponse.json({ ok });
}
