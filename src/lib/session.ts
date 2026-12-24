import { createHmac, timingSafeEqual } from "node:crypto";

// Stateless HMAC-signed session: base64url({exp,gen}).base64url(hmac). Bumping
// SESSION_GENERATION revokes every issued token ("log out everywhere").

export const SESSION_COOKIE = "__Host-ps_admin";
export const SESSION_TTL_SECONDS = 12 * 60 * 60;

function sign(payload: string, secret: string): Buffer {
  if (Buffer.byteLength(secret) < 32) throw new Error("SESSION_SECRET must be at least 32 bytes");
  return createHmac("sha256", secret).update(payload).digest();
}

export function createSessionToken(secret: string, gen: string, nowMs: number = Date.now()): string {
  const exp = Math.floor(nowMs / 1000) + SESSION_TTL_SECONDS;
  const payload = Buffer.from(JSON.stringify({ exp, gen })).toString("base64url");
  return `${payload}.${sign(payload, secret).toString("base64url")}`;
}

export function verifySessionToken(token: string | undefined, secret: string, gen: string, nowMs: number = Date.now()): boolean {
  const [payload, sig, extra] = token?.split(".") ?? [];
  if (!payload || !sig || extra !== undefined || !gen) return false;
  try {
    const expected = sign(payload, secret);
    const given = Buffer.from(sig, "base64url");
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return false;
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { exp?: unknown; gen?: unknown };
    return typeof claims.exp === "number" && claims.exp * 1000 > nowMs && claims.gen === gen;
  } catch {
    return false;
  }
}

/** When a token already verified above was issued, in ms. */
export function sessionIssuedAt(token: string): number {
  const { exp } = JSON.parse(Buffer.from(token.split(".")[0], "base64url").toString("utf8")) as { exp: number };
  return (exp - SESSION_TTL_SECONDS) * 1000;
}
