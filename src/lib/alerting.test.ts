import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CheckResult } from "@/lib/checks";

type Row = { check_key: string; status: string; since?: Date; last_notified_at: Date | null; muted_until: Date | null };
const state = new Map<string, Row>();
let clock = new Date();
const notify = vi.fn(async (text: string) => { void text; return true; });

vi.mock("@/lib/telegram", () => ({ notify: (t: string) => notify(t) }));
vi.mock("@/lib/ga", () => ({ gaDay: async () => ({ users: 41, views: 120, topSource: "facebook.com" }) }));
vi.mock("@/lib/ops", () => ({ yesterdayCounts: async () => ({ published: 3156, enriched: 12 }), openInboxCount: async () => 3 }));
vi.mock("@/lib/db", () => ({
  getPool: () => ({
    query: async (sql: string, params: unknown[] = []) => {
      if (sql.includes("set_alert_state")) {
        const [key, status, , notified] = params as [string, string, string, boolean];
        const prev = state.get(key);
        state.set(key, { check_key: key, status, since: prev?.status === status ? prev.since : clock, muted_until: prev?.muted_until ?? null, last_notified_at: notified ? clock : prev?.last_notified_at ?? null });
        return { rows: [] };
      }
      if (sql.includes("alert_state_v")) return { rows: [...state.values()].filter((r) => !params.length || r.check_key === params[0]) };
      throw new Error(`unexpected sql ${sql}`);
    },
  }),
}));

const { applyAlerts, sendDigestIfDue } = await import("@/lib/alerting");

const H = 3_600_000;
const result = (status: CheckResult["status"]): CheckResult[] => [{ key: "import", label: "Import", status, value: "x" }];
async function at(ms: number, status: CheckResult["status"]) {
  clock = new Date(ms);
  await applyAlerts(result(status), clock);
}

beforeEach(() => { state.clear(); notify.mockClear(); });

describe("applyAlerts", () => {
  it("notifiesOnlyOnTransitionAndEvery24h", async () => {
    const t0 = Date.UTC(2026, 11, 1, 10);
    await at(t0, "green");
    expect(notify).not.toHaveBeenCalled();
    await at(t0 + 15 * 60_000, "red");
    expect(notify).toHaveBeenCalledTimes(1);
    await at(t0 + 30 * 60_000, "red");
    await at(t0 + 23 * H, "red");
    await at(t0 + 24 * H, "unknown");
    expect(notify).toHaveBeenCalledTimes(1);
    await at(t0 + 15 * 60_000 + 24 * H, "red");
    expect(notify).toHaveBeenCalledTimes(2);
    // flap red -> green -> red within 15 min: one message per transition
    await at(t0 + 25 * H, "green");
    await at(t0 + 25 * H + 5 * 60_000, "red");
    await at(t0 + 25 * H + 10 * 60_000, "red");
    expect(notify).toHaveBeenCalledTimes(4);
    expect(notify.mock.calls[2][0]).toMatch(/OK/);
    expect(notify.mock.calls[3][0]).toMatch(/ROUGE/);
  });

  it("mutedCheckDoesNotNotify", async () => {
    const t0 = Date.UTC(2026, 11, 1, 10);
    state.set("import", { check_key: "import", status: "unknown", last_notified_at: null, muted_until: new Date(t0 + 2 * H) });
    await at(t0, "red");
    await at(t0 + H, "green");
    await at(t0 + H + 1, "red");
    expect(notify).not.toHaveBeenCalled();
    expect(state.get("import")?.status).toBe("red");
    await at(t0 + 3 * H, "red");
    expect(notify).toHaveBeenCalledTimes(1);
  });
});

describe("failed send", () => {
  it("retriesOnNextTickWhenTelegramFails", async () => {
    const t0 = Date.UTC(2026, 11, 1, 10);
    notify.mockResolvedValueOnce(false);
    await at(t0, "red");
    expect(state.get("import")?.status).toBe("red");
    expect(state.get("import")?.last_notified_at).toBeNull();
    await at(t0 + 15 * 60_000, "red");
    expect(notify).toHaveBeenCalledTimes(2);
    expect(state.get("import")?.last_notified_at).not.toBeNull();
    await at(t0 + 30 * 60_000, "red");
    expect(notify).toHaveBeenCalledTimes(2);
  });
});

describe("failed first send of an episode", () => {
  it("failedFirstRedSendIsRetriedNextTick", async () => {
    const t0 = Date.UTC(2026, 11, 1, 10);
    state.set("import", { check_key: "import", status: "green", since: new Date(t0 - H), last_notified_at: new Date(t0 - 10 * 60_000), muted_until: null });
    notify.mockResolvedValueOnce(false);
    await at(t0, "red");
    await at(t0 + 15 * 60_000, "red");
    expect(notify).toHaveBeenCalledTimes(2);
    await at(t0 + 30 * 60_000, "red");
    expect(notify).toHaveBeenCalledTimes(2);
  });

  it("failedRecoverySendIsRetriedNextTick", async () => {
    const t0 = Date.UTC(2026, 11, 1, 10);
    await at(t0, "red");
    notify.mockResolvedValueOnce(false);
    await at(t0 + 15 * 60_000, "green");
    await at(t0 + 30 * 60_000, "green");
    expect(notify).toHaveBeenCalledTimes(3);
    expect(notify.mock.calls[2][0]).toMatch(/OK/);
    await at(t0 + 45 * 60_000, "green");
    expect(notify).toHaveBeenCalledTimes(3);
  });
});

describe("sendDigestIfDue", () => {
  it("digestSentOncePerParisDay", async () => {
    // 20 Dec 2026: Paris is UTC+1
    const run = async (iso: string) => { clock = new Date(iso); return sendDigestIfDue(clock); };
    expect(await run("2026-12-20T07:59:00Z")).toBe(false);
    expect(await run("2026-12-20T08:00:00Z")).toBe(true);
    expect(notify.mock.calls[0][0]).toContain("41");
    expect(notify.mock.calls[0][0]).toContain("3156");
    expect(await run("2026-12-20T08:05:00Z")).toBe(false); // restart at 09:05
    expect(await run("2026-12-20T22:59:00Z")).toBe(false); // 23:59 Paris
    expect(await run("2026-12-20T23:30:00Z")).toBe(false); // 00:30 Paris next day, before 09:00
    expect(await run("2026-12-21T08:10:00Z")).toBe(true);
    expect(notify).toHaveBeenCalledTimes(2);
  });
});
