import { NextResponse } from "next/server";
import { isChatId } from "@/lib/admin-settings";
import { isAuthenticated } from "@/lib/guard";
import { notify } from "@/lib/telegram";

// chat: a destination being added; without it, the main chat.
export async function POST(request: Request): Promise<Response> {
  if (!(await isAuthenticated())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { chat = "" } = ((await request.json().catch(() => null)) ?? {}) as { chat?: unknown };
  if (chat !== "" && !isChatId(chat)) return NextResponse.json({ error: "bad request" }, { status: 400 });
  const ok = await notify(`Alerte de test depuis le back office Paname Spot. ${process.env.ADMIN_ORIGIN ?? "https://admin.panamespot.fr"}`, chat);
  return NextResponse.json({ ok });
}
