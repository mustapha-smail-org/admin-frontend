import { afterEach, describe, expect, it, vi } from "vitest";
import { latestFetcher } from "@/lib/latest";

afterEach(() => vi.unstubAllGlobals());

describe("latestFetcher", () => {
  it("staleTabResponseDiscarded", async () => {
    // The first (feedback) request is slow and ignores abort; the second (reports) is fast.
    let releaseSlow!: () => void;
    const slow = new Promise<void>((r) => (releaseSlow = r));
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      if (url.includes("feedback")) await slow;
      return { ok: true, json: async () => ({ tab: url.includes("feedback") ? "feedback" : "report" }) };
    }));
    const load = latestFetcher();
    const old = load<{ tab: string }>("/api/inbox?kind=feedback");
    const fresh = await load<{ tab: string }>("/api/inbox?kind=report");
    releaseSlow();
    expect(fresh).toEqual({ tab: "report" });
    expect(await old).toBeUndefined();
  });
});
