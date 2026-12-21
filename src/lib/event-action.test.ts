import { afterEach, describe, expect, it, vi } from "vitest";
import { eventAction, pinUntil } from "@/lib/event-action";

afterEach(() => vi.unstubAllGlobals());

describe("event actions", () => {
  it("pinUntilAcceptsUpTo90Days", () => {
    const now = new Date("2026-12-21T10:00:00Z");
    expect(pinUntil("2026-12-28", now)).toBe("2026-12-28T22:59:00.000Z");
    expect(pinUntil("2026-12-20", now)).toBeUndefined();
    expect(pinUntil("2027-06-01", now)).toBeUndefined();
    expect(pinUntil("demain", now)).toBeUndefined();
  });

  it("postsTheAction", async () => {
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await eventAction("e1", "hide", { note: "annulé" })).toBe(true);
    expect(JSON.parse((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as string)).toEqual({ id: "e1", action: "hide", note: "annulé" });
    fetchMock.mockResolvedValueOnce(new Response("{}", { status: 503 }));
    expect(await eventAction("e1", "reenrich")).toBe(false);
  });
});
