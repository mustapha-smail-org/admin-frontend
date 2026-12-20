import { beforeAll, describe, expect, it, vi } from "vitest";
import { verifyLogin } from "@/lib/auth";
import { setTestEnv, TEST_PASSWORD, totpAt } from "@/test-env";

vi.mock("@/lib/telegram", () => ({ notify: vi.fn(async () => {}) }));

beforeAll(setTestEnv);

describe("verifyLogin", () => {
  it("rejectsWrongTotp", async () => {
    const code = totpAt(Date.now());
    const wrong = String((Number(code) + 1) % 1_000_000).padStart(6, "0");
    expect(await verifyLogin(TEST_PASSWORD, wrong, "10.0.0.1")).toBe("bad");
    expect(await verifyLogin("not the password", totpAt(Date.now()), "10.0.0.1")).toBe("bad");
  });

  it("accepts the right password and code, but not the same code twice", async () => {
    const code = totpAt(Date.now());
    expect(await verifyLogin(TEST_PASSWORD, code, "10.0.0.2")).toBe("ok");
    expect(await verifyLogin(TEST_PASSWORD, code, "10.0.0.2")).toBe("bad");
  });

  it("locksAfter5Failures", async () => {
    for (let i = 0; i < 5; i++) expect(await verifyLogin("nope", "000000", "10.0.0.3")).toBe("bad");
    vi.useFakeTimers({ now: Date.now() + 90_000, toFake: ["Date"] });
    try {
      expect(await verifyLogin(TEST_PASSWORD, totpAt(Date.now()), "10.0.0.3")).toBe("locked");
      expect(await verifyLogin(TEST_PASSWORD, totpAt(Date.now()), "10.0.0.4")).toBe("ok");
    } finally {
      vi.useRealTimers();
    }
  });

  it("lets only one of two concurrent logins use the same code", async () => {
    vi.useFakeTimers({ now: Date.now() + 300_000, toFake: ["Date"] });
    try {
      const code = totpAt(Date.now());
      const results = await Promise.all([verifyLogin(TEST_PASSWORD, code, "10.0.0.5"), verifyLogin(TEST_PASSWORD, code, "10.0.0.6")]);
      expect(results.sort()).toEqual(["bad", "ok"]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("alerts once after 20 failures in an hour from any IP", async () => {
    const { notify } = await import("@/lib/telegram");
    for (let i = 0; i < 25; i++) await verifyLogin("nope", "000000", `10.1.0.${i}`);
    const calls = vi.mocked(notify).mock.calls.filter(([t]) => t.startsWith("Échecs de connexion répétés"));
    expect(calls).toHaveLength(1);
  });
});
