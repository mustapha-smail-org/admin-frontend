import { describe, expect, it, vi } from "vitest";

const query = vi.fn(async (sql: string, params?: unknown[]) => { void sql; void params; return { rows: [{ n: 2 }] }; });
vi.mock("@/lib/db", () => ({ getPool: () => ({ query }) }));
const { activeAlerts, newMessages, openReportCount } = await import("@/lib/ops");

describe("ops", () => {
  it("badgeCountsUnmutedCriticalAlertsOnly", () => {
    const now = Date.parse("2026-12-21T10:00:00Z");
    const s = (check_key: string, status: string, mutedFor?: number) => ({ check_key, status, muted_until: mutedFor === undefined ? null : new Date(now + mutedFor) });
    expect(activeAlerts([s("import", "green"), s("import:warn", "red"), s("event:report", "red")], now)).toBe(0);
    expect(activeAlerts([s("import", "red"), s("rule:a", "red"), s("server", "red", 60_000), s("quota", "red", -60_000)], now)).toBe(3);
  });

  it("newMessagesReadTheRightView", async () => {
    const since = new Date(0);
    await newMessages("report", since);
    expect(query.mock.calls[0][0]).toMatch(/event_title from admin_api\.reports_v/);
    await newMessages("feedback", since);
    expect(query.mock.calls[1][0]).toMatch(/null as event_title from admin_api\.feedback_v/);
    expect(await openReportCount()).toBe(2);
  });
});
