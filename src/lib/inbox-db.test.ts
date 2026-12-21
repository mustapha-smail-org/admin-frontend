import { beforeEach, describe, expect, it, vi } from "vitest";

const query = vi.fn<(sql: string, params: unknown[]) => Promise<{ rows: unknown[] }>>(async () => ({ rows: [] }));
vi.mock("@/lib/db", () => ({ getPool: () => ({ query }) }));

const { setStatus, listInbox, encodeCursor } = await import("@/lib/inbox-db");

beforeEach(() => {
  query.mockClear();
  process.env.ADMIN_USERNAME = "mustapha";
});

describe("inbox db", () => {
  it("statusChangeCallsRightFunction", async () => {
    await setStatus("feedback", "12", "RESOLVED");
    expect(query.mock.calls[0][0]).toContain("admin_api.set_feedback_status(");
    expect(query.mock.calls[0][1]).toEqual(["12", "RESOLVED", "mustapha", null]);
    await setStatus("report", "7", "DISMISSED");
    expect(query.mock.calls[1][0]).toContain("admin_api.set_report_status(");
  });

  it("noteIsSaved", async () => {
    await setStatus("report", "7", "IN_REVIEW", "  doublon de #3 ");
    expect(query.mock.calls[0][1]).toEqual(["7", "IN_REVIEW", "mustapha", "doublon de #3"]);
  });

  it("failsClosedWithoutActorOrOnBadInput", async () => {
    await expect(setStatus("report", "7; drop", "OPEN")).rejects.toThrow();
    await expect(setStatus("report", "7", "NOPE" as never)).rejects.toThrow();
    delete process.env.ADMIN_USERNAME;
    await expect(setStatus("report", "7", "OPEN")).rejects.toThrow(/ADMIN_USERNAME/);
    expect(query).not.toHaveBeenCalled();
  });

  it("pagesByKeysetAndRejectsForgedCursors", async () => {
    const rows = Array.from({ length: 51 }, (_, i) => ({ id: String(100 - i) }));
    query.mockResolvedValueOnce({ rows });
    const page = await listInbox("feedback", "OPEN");
    expect(page.rows).toHaveLength(50);
    expect(page.nextCursor).toBe(encodeCursor("51"));
    await listInbox("feedback", undefined, page.nextCursor);
    expect(query.mock.calls[1][1]).toEqual([null, "51", null]);
    await expect(listInbox("feedback", undefined, Buffer.from("v1:1 or 1=1").toString("base64url"))).rejects.toThrow(/cursor/);
    expect(JSON.stringify(query.mock.calls[0][0])).not.toContain("email");
  });

  it("filtersByKnownTypeOnly", async () => {
    query.mockResolvedValueOnce({ rows: [] });
    await listInbox("report", "OPEN", undefined, "EVENT_CANCELLED");
    expect(query.mock.calls[0][1]).toEqual(["OPEN", null, "EVENT_CANCELLED"]);
    expect(query.mock.calls[0][0]).toContain("event_id");
    await expect(listInbox("feedback", undefined, undefined, "EVENT_CANCELLED")).rejects.toThrow(/type/);
    await expect(listInbox("report", undefined, undefined, "x' or 1=1")).rejects.toThrow(/type/);
  });
});
