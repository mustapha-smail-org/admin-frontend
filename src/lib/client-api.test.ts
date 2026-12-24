import { afterEach, describe, expect, it, vi } from "vitest";
import { isFailure, post } from "@/lib/client-api";

afterEach(() => vi.unstubAllGlobals());

describe("post", () => {
  it("returnsTheAnswerOrAReason", async () => {
    const answer = (status: number, body = "{}") => vi.stubGlobal("fetch", vi.fn(async () => new Response(body, { status })));
    answer(200, '{"count":10}');
    expect(await post("/x", { a: 1 })).toEqual({ count: 10 });
    for (const [status, text] of [[400, /refusée/], [401, /expirée/], [409, /catalog-service/], [503, /indisponible/]] as const) {
      answer(status);
      const r = await post("/x");
      expect(isFailure(r) && r.failed).toMatch(text);
    }
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("offline"); }));
    expect(await post("/x")).toEqual({ failed: "pas de connexion" });
  });
});
