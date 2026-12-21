import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ getPool: () => ({ query: vi.fn() }) }));
const { hasActiveAlert } = await import("@/lib/ops");

describe("ops", () => {
  it("mutedRedChecksDoNotLightTheNavDot", () => {
    const now = Date.parse("2026-12-21T10:00:00Z");
    expect(hasActiveAlert([{ status: "green", muted_until: null }], now)).toBe(false);
    expect(hasActiveAlert([{ status: "red", muted_until: null }], now)).toBe(true);
    expect(hasActiveAlert([{ status: "red", muted_until: new Date(now + 60_000) }], now)).toBe(false);
    expect(hasActiveAlert([{ status: "red", muted_until: new Date(now - 60_000) }], now)).toBe(true);
  });
});
