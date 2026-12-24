import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import AdminLayout from "@/app/(admin)/layout";
import { createSessionToken, SESSION_COOKIE } from "@/lib/session";
import { setTestEnv } from "@/test-env";

let token: string | undefined;
vi.mock("next/headers", () => ({ cookies: async () => ({ get: (name: string) => (name === SESSION_COOKIE && token ? { value: token } : undefined) }) }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((to: string) => { throw new Error(`redirect:${to}`); }),
  usePathname: () => "/",
  useRouter: () => ({ replace: vi.fn() }),
}));

vi.mock("@/lib/ops", async (orig) => ({
  activeAlerts: (await orig<typeof import("@/lib/ops")>()).activeAlerts,
  alertStates: async () => [{ check_key: "mapTiles", status: "red", since: new Date(), last_notified_at: null, muted_until: null }],
  openInboxCount: async () => { throw new Error("db down"); },
}));

vi.mock("@/lib/revocation", () => ({ isRevoked: async () => false }));

beforeAll(setTestEnv);
beforeEach(() => { token = undefined; });

describe("admin layout guard", () => {
  it("redirects to /login without a valid session", async () => {
    await expect(AdminLayout({ children: null })).rejects.toThrow("redirect:/login");
    token = createSessionToken(process.env.SESSION_SECRET!, "0");
    await expect(AdminLayout({ children: null })).rejects.toThrow("redirect:/login");
  });

  it("renders the shell with a valid session", async () => {
    token = createSessionToken(process.env.SESSION_SECRET!, "1");
    const el = await AdminLayout({ children: null });
    expect(el.props).toMatchObject({ alerts: 1, messages: undefined });
  });
});
