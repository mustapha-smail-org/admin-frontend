import { cookies } from "next/headers";
import { isRevoked } from "@/lib/revocation";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/session";

// Second check behind proxy.ts: server layouts and every /api/* handler call this.
export async function isAuthenticated(): Promise<boolean> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return verifySessionToken(token, process.env.SESSION_SECRET ?? "", process.env.SESSION_GENERATION ?? "") && !(await isRevoked(token));
}
