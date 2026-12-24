import { NextResponse } from "next/server";
import { notifyLogin } from "@/lib/alerting";
import { clientIp, verifyLogin } from "@/lib/auth";
import { createSessionToken, SESSION_COOKIE, SESSION_TTL_SECONDS } from "@/lib/session";

export async function POST(request: Request): Promise<Response> {
  const body = (await request.json().catch(() => null)) as { password?: unknown; totp?: unknown } | null;
  const { password, totp } = body ?? {};
  if (typeof password !== "string" || typeof totp !== "string" || password.length > 256 || totp.length > 6) {
    return NextResponse.json({ error: "bad request" }, { status: 400 });
  }

  const ip = clientIp(request.headers);
  const result = await verifyLogin(password, totp, ip);
  if (result === "locked") return NextResponse.json({ error: "too many attempts" }, { status: 429 });
  if (result === "bad") return NextResponse.json({ error: "invalid credentials" }, { status: 401 });

  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, createSessionToken(process.env.SESSION_SECRET!, process.env.SESSION_GENERATION!), {
    httpOnly: true,
    secure: true,
    sameSite: "strict",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
  const ua = (request.headers.get("user-agent") ?? "inconnu").slice(0, 200);
  void notifyLogin(`Nouvelle connexion admin — IP ${ip} — ${ua}`);
  return res;
}
