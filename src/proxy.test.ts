import { NextRequest } from "next/server";
import { beforeAll, describe, expect, it } from "vitest";
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { config, proxy } from "@/proxy";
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
  it("postWithForeignOriginIs403", () => {
    expect(proxy(req("/api/login", { method: "POST", origin: "https://evil.example" })).status).toBe(403);
    expect(proxy(req("/api/logout", { method: "POST", origin: "https://evil.example", session: true })).status).toBe(403);
    expect(proxy(req("/api/login", { method: "POST" })).status).toBe(403);
    expect(proxy(req("/api/login", { method: "POST", origin: ADMIN })).status).toBe(200);
  });

  it("allResponsesNoindex", () => {
    const responses = [
      proxy(req("/login")),
      proxy(req("/")),
      proxy(req("/api/anything")),
      proxy(req("/", { session: true })),
      proxy(req("/api/login", { method: "POST", origin: "https://evil.example" })),
    ];
    for (const res of responses) expect(res.headers.get("x-robots-tag")).toBe("noindex, nofollow");
  });

  it("gates pages and APIs on a valid session", () => {
    const page = proxy(req("/inbox"));
    expect(page.status).toBe(307);
    expect(page.headers.get("location")).toBe(`${ADMIN}/login`);
    expect(proxy(req("/api/anything")).status).toBe(401);
    expect(proxy(req("/inbox", { session: true })).status).toBe(200);
    expect(proxy(req("/healthz")).status).toBe(200);
  });

  it("gates the image optimizer like any page", () => {
    const url = "/_next/image?url=%2Fx.png&w=64&q=75";
    expect(unstable_doesMiddlewareMatch({ config, url })).toBe(true);
    expect(unstable_doesMiddlewareMatch({ config, url: "/_next/static/chunks/a.js" })).toBe(false);
    expect(proxy(req(url)).status).toBe(307);
  });

  it("rejects a session from an older generation", () => {
    process.env.SESSION_GENERATION = "2";
    try {
      expect(proxy(req("/", { session: true })).status).toBe(307);
    } finally {
      process.env.SESSION_GENERATION = "1";
    }
  });
});
