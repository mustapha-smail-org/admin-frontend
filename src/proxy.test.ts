import { NextRequest } from "next/server";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { config, proxy } from "@/proxy";

const isRevoked = vi.fn(async () => false);
vi.mock("@/lib/revocation", () => ({ isRevoked: () => isRevoked() }));
import { createSessionToken, SESSION_COOKIE } from "@/lib/session";
import { setTestEnv } from "@/test-env";

beforeAll(setTestEnv);

const ADMIN = "https://admin.panamespot.fr";
function req(path: string, init: { method?: string; origin?: string; session?: boolean } = {}): NextRequest {
  const headers = new Headers();
  if (init.origin) headers.set("origin", init.origin);
  if (init.session) headers.set("cookie", `${SESSION_COOKIE}=${createSessionToken(process.env.SESSION_SECRET!, "1")}`);
  return new NextRequest(`${ADMIN}${path}`, { method: init.method ?? "GET", headers });
}

describe("proxy", () => {
  it("postWithForeignOriginIs403", async () => {
    expect((await proxy(req("/api/login", { method: "POST", origin: "https://evil.example" }))).status).toBe(403);
    expect((await proxy(req("/api/logout", { method: "POST", origin: "https://evil.example", session: true }))).status).toBe(403);
    expect((await proxy(req("/api/login", { method: "POST" }))).status).toBe(403);
    expect((await proxy(req("/api/login", { method: "POST", origin: ADMIN }))).status).toBe(200);
  });

  it("allResponsesNoindex", async () => {
    const responses = await Promise.all([
      proxy(req("/login")),
      proxy(req("/")),
      proxy(req("/api/anything")),
      proxy(req("/", { session: true })),
      proxy(req("/api/login", { method: "POST", origin: "https://evil.example" })),
    ]);
    for (const res of responses) expect(res.headers.get("x-robots-tag")).toBe("noindex, nofollow");
  });

  it("gates pages and APIs on a valid session", async () => {
    const page = await proxy(req("/inbox"));
    expect(page.status).toBe(307);
    expect(page.headers.get("location")).toBe(`${ADMIN}/login`);
    expect((await proxy(req("/api/anything"))).status).toBe(401);
    expect((await proxy(req("/inbox", { session: true }))).status).toBe(200);
    expect((await proxy(req("/healthz"))).status).toBe(200);
  });

  it("gates the image optimizer like any page", async () => {
    const url = "/_next/image?url=%2Fx.png&w=64&q=75";
    expect(unstable_doesMiddlewareMatch({ config, url })).toBe(true);
    expect(unstable_doesMiddlewareMatch({ config, url: "/_next/static/chunks/a.js" })).toBe(false);
    expect((await proxy(req(url))).status).toBe(307);
  });

  it("rejects a session closed by Tout déconnecter", async () => {
    isRevoked.mockResolvedValueOnce(true);
    expect((await proxy(req("/", { session: true }))).status).toBe(307);
  });

  it("rejects a session from an older generation", async () => {
    process.env.SESSION_GENERATION = "2";
    try {
      expect((await proxy(req("/", { session: true }))).status).toBe(307);
    } finally {
      process.env.SESSION_GENERATION = "1";
    }
  });
});
