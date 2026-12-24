import { beforeAll, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/login/route";
import { notifyLogin as notify } from "@/lib/alerting";
import { SESSION_COOKIE } from "@/lib/session";
import { setTestEnv, TEST_PASSWORD, totpAt } from "@/test-env";

vi.mock("@/lib/alerting", () => ({ notifyLogin: vi.fn(async () => {}) }));

beforeAll(setTestEnv);

function login(body: unknown, ip: string): Request {
  return new Request("https://admin.panamespot.fr/api/login", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": `6.6.6.6, ${ip}`, "user-agent": "TestUA/1.0" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/login", () => {
  it("successfulLoginNotifies", async () => {
    const res = await POST(login({ password: TEST_PASSWORD, totp: totpAt(Date.now()) }, "203.0.113.7"));
    expect(res.status).toBe(200);
    const cookie = res.headers.get("set-cookie")!;
    expect(cookie).toContain(`${SESSION_COOKIE}=`);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/Secure/i);
    expect(cookie).toMatch(/SameSite=strict/i);
    expect(cookie).toMatch(/Max-Age=43200/);
    expect(notify).toHaveBeenCalledWith(expect.stringContaining("203.0.113.7"));
    expect(notify).toHaveBeenCalledWith(expect.stringContaining("TestUA/1.0"));
  });

  it("keys the limiter on the Caddy-set (right-most) IP and answers 401 then 429", async () => {
    for (let i = 0; i < 5; i++) expect((await POST(login({ password: "x", totp: "000000" }, "198.51.100.9"))).status).toBe(401);
    expect((await POST(login({ password: "x", totp: "000000" }, "198.51.100.9"))).status).toBe(429);
    expect((await POST(login({ password: "x", totp: "000000" }, "198.51.100.10"))).status).toBe(401);
  });

  it("rejects a malformed body without a cookie", async () => {
    const res = await POST(login({ password: 1 }, "198.51.100.11"));
    expect(res.status).toBe(400);
    expect(res.headers.get("set-cookie")).toBeNull();
  });
});
