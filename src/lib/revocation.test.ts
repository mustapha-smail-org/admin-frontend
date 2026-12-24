import { beforeEach, describe, expect, it, vi } from "vitest";

const query = vi.fn();
vi.mock("@/lib/db", () => ({ getPool: () => ({ query }) }));
const { isRevoked, revokeAllSessions } = await import("@/lib/revocation");
const { createSessionToken } = await import("@/lib/session");

const token = (at: number) => createSessionToken("s".repeat(32), "1", at);
const now = Date.now();

beforeEach(() => {
  (globalThis as { __validAfter?: unknown }).__validAfter = undefined;
  query.mockReset();
  process.env.ADMIN_USERNAME = "mustapha";
});

describe("revocation", () => {
  it("refusesTokensIssuedBeforeTheSavedInstant", async () => {
    query.mockResolvedValue({ rows: [{ value: String(now) }] });
    expect(await isRevoked(token(now - 60_000))).toBe(true);
    expect(await isRevoked(token(now + 60_000))).toBe(false);
    expect(query).toHaveBeenCalledTimes(1); // cached
    expect(await isRevoked(undefined)).toBe(true);
  });

  it("revokingRefusesCurrentSessionsButNotTheNextLogin", async () => {
    query.mockResolvedValue({ rows: [] });
    expect(await isRevoked(token(now))).toBe(false);
    await revokeAllSessions(now);
    expect(query.mock.calls[1][1]).toEqual(["admin.sessions-valid-after", expect.stringMatching(/^\d+$/), "mustapha"]);
    expect(await isRevoked(token(now))).toBe(true);
    expect(await isRevoked(token(now + 2_000))).toBe(false);
  });

  it("aDatabaseOutageDoesNotLockOut", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    query.mockRejectedValue(new Error("down"));
    expect(await isRevoked(token(now))).toBe(false);
  });
});
