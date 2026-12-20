import { scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { Secret, TOTP } from "otpauth";
import { loginLimiter } from "@/lib/loginLimiter";

// Keep in sync with scripts/hash-password.mjs.
const SCRYPT = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const scryptAsync = promisify(scrypt) as (pw: string, salt: Buffer, len: number, opts: typeof SCRYPT) => Promise<Buffer>;

let lastTotpCounter = -1;

async function passwordMatches(password: string, stored: string): Promise<boolean> {
  const [scheme, salt, hash] = stored.split(":");
  if (scheme !== "scrypt" || !salt || !hash) return false;
  const expected = Buffer.from(hash, "base64url");
  const actual = await scryptAsync(password, Buffer.from(salt, "base64url"), expected.length, SCRYPT);
  return timingSafeEqual(actual, expected);
}

function totpCounter(code: string, secret: string): number | null {
  const totp = new TOTP({ secret: Secret.fromBase32(secret) });
  const delta = totp.validate({ token: code, window: 1, afterCounter: lastTotpCounter });
  return delta === null ? null : totp.counter() + delta;
}

export function clientIp(headers: Headers): string {
  // Caddy overwrites X-Forwarded-For with the peer address, so the right-most entry is the real client.
  return headers.get("x-forwarded-for")?.split(",").pop()?.trim() || "unknown";
}

export async function verifyLogin(password: string, totp: string, ip: string): Promise<"ok" | "bad" | "locked"> {
  if (loginLimiter.isLocked(ip)) return "locked";
  const hash = process.env.ADMIN_PASSWORD_HASH;
  const secret = process.env.ADMIN_TOTP_SECRET;
  // TOTP first: without a valid code the (costly) scrypt never runs, so the password cannot be brute-forced alone.
  const counter = hash && secret && /^\d{6}$/.test(totp) ? totpCounter(totp, secret) : null;
  if (counter === null || !(await passwordMatches(password, hash!))) {
    loginLimiter.recordFailure(ip);
    return "bad";
  }
  if (counter <= lastTotpCounter) return "bad"; // a concurrent login used this code during the scrypt await
  lastTotpCounter = counter;
  loginLimiter.reset(ip);
  return "ok";
}
