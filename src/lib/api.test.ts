import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.fn(async () => true);
vi.mock("@/lib/guard", () => ({ isAuthenticated: () => auth() }));
const { handle, jsonBody } = await import("@/lib/api");

beforeEach(() => { auth.mockResolvedValue(true); vi.spyOn(console, "error").mockImplementation(() => {}); });
const failing = (e: unknown) => handle(async () => { throw e; });

describe("handle", () => {
  it("mapsResultsAndFailures", async () => {
    expect(await (await handle(async () => undefined)).json()).toEqual({ ok: true });
    expect(await (await handle(async () => ({ a: 1 }))).json()).toEqual({ a: 1 });
    expect((await failing(new Error("invalid input"))).status).toBe(400);
    expect((await failing(Object.assign(new Error("no row"), { code: "P0002" }))).status).toBe(409);
    expect((await failing(new Error("down"))).status).toBe(503);
  });

  it("runsNothingWithoutASession", async () => {
    auth.mockResolvedValue(false);
    const run = vi.fn();
    expect((await handle(run)).status).toBe(401);
    expect(run).not.toHaveBeenCalled();
  });

  it("badJsonIsAnEmptyBody", async () => {
    expect(await jsonBody(new Request("http://x", { method: "POST", body: "{" }))).toEqual({});
  });
});
