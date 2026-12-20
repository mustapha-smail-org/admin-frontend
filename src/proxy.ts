import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/session";

export const config = { matcher: ["/((?!_next/static|_next/image).*)"] };

const PUBLIC_PATHS = new Set(["/login", "/api/login", "/healthz", "/robots.txt"]);
const SAFE_METHODS = new Set(["GET", "HEAD"]);

function noindex(res: NextResponse): NextResponse {
  res.headers.set("X-Robots-Tag", "noindex, nofollow");
  return res;
}

export function proxy(request: NextRequest): NextResponse {
  const allowedOrigin = process.env.ADMIN_ORIGIN ?? "https://admin.panamespot.fr";
  if (!SAFE_METHODS.has(request.method) && request.headers.get("origin") !== allowedOrigin) {
    return noindex(NextResponse.json({ error: "forbidden" }, { status: 403 }));
  }

  const { pathname } = request.nextUrl;
  const authed = verifySessionToken(
    request.cookies.get(SESSION_COOKIE)?.value,
    process.env.SESSION_SECRET ?? "",
    process.env.SESSION_GENERATION ?? "",
  );
  if (authed || PUBLIC_PATHS.has(pathname)) return noindex(NextResponse.next());

  if (pathname.startsWith("/api/")) return noindex(NextResponse.json({ error: "unauthorized" }, { status: 401 }));
  return noindex(NextResponse.redirect(new URL("/login", request.url)));
}
