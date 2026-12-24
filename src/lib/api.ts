import { NextResponse } from "next/server";
import { isAuthenticated } from "@/lib/guard";

const status = (error: string, code: number) => NextResponse.json({ error }, { status: code });

// Shared by the v3 routes: session check, JSON answer, and which failure is whose fault.
// POST bodies are safe from other sites: the proxy refuses any POST with a foreign Origin.
export async function handle(run: () => Promise<unknown>): Promise<Response> {
  if (!(await isAuthenticated())) return status("unauthorized", 401);
  try {
    return NextResponse.json((await run()) ?? { ok: true });
  } catch (e) {
    if (e instanceof Error && /^invalid/.test(e.message)) return status("bad request", 400);
    // P0002: the row does not exist yet, catalog-service has not run its migration.
    if ((e as { code?: string }).code === "P0002") return status("not migrated", 409);
    console.error(`api: ${e instanceof Error ? e.name : "error"}`);
    return status("unavailable", 503);
  }
}

export const jsonBody = async (request: Request) => ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>;
