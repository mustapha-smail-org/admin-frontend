import { beforeEach, describe, expect, it, vi } from "vitest";

const query = vi.fn<(sql: string, params: unknown[]) => Promise<{ rows: unknown[] }>>(async () => ({ rows: [] }));
vi.mock("@/lib/db", () => ({ getPool: () => ({ query }) }));

const { listCatalog, setHidden, setPin, requestReenrich, encodeCursor, escapeLike, PROBLEMS } = await import("@/lib/catalog-db");

beforeEach(() => {
  query.mockClear();
  process.env.ADMIN_USERNAME = "mustapha";
});

describe("catalog db", () => {
  it("problemsTabListsInvertedTimesAndNoCoords", async () => {
    expect(PROBLEMS).toBe("live AND NOT hidden AND (inverted_times OR NOT has_coords OR NOT has_image OR enrichment_failures >= 2)");
    await listCatalog("problems");
    expect(query.mock.calls[0][0]).toContain(PROBLEMS);
    expect(query.mock.calls[0][0]).toContain("admin_api.events_v");
    await listCatalog("hidden");
    expect(query.mock.calls[1][0]).not.toContain(PROBLEMS);
    expect(query.mock.calls[1][0]).toContain("hidden");
  });

  it("hideRequiresNote", async () => {
    await expect(setHidden("e1", true, "  ")).rejects.toThrow();
    await expect(setHidden("e1", true, undefined)).rejects.toThrow();
    expect(query).not.toHaveBeenCalled();
    await setHidden("e1", true, " spam ");
    expect(query.mock.calls[0][0]).toContain("admin_api.set_event_hidden(");
    expect(query.mock.calls[0][1]).toEqual(["e1", true, "mustapha", "spam"]);
    await setHidden("e1", false);
    expect(query.mock.calls[1][1]).toEqual(["e1", false, "mustapha", null]);
  });

  it("pinMustBeFutureAndWithin90Days", async () => {
    const day = 86_400_000;
    await expect(setPin("e1", new Date(Date.now() - 1000).toISOString())).rejects.toThrow();
    await expect(setPin("e1", new Date(Date.now() + 91 * day).toISOString())).rejects.toThrow();
    await expect(setPin("e1", "nope")).rejects.toThrow();
    expect(query).not.toHaveBeenCalled();
    const until = new Date(Date.now() + 7 * day).toISOString();
    await setPin("e1", until);
    expect(query.mock.calls[0][0]).toContain("admin_api.set_event_pin(");
    expect(query.mock.calls[0][1]).toEqual(["e1", new Date(until).toISOString(), "mustapha"]);
    await setPin("e1", null);
    expect(query.mock.calls[1][1]).toEqual(["e1", null, "mustapha"]);
  });

  it("reenrichCallsFunctionWithIdAndActor", async () => {
    await requestReenrich("e1");
    expect(query.mock.calls[0][0]).toContain("admin_api.request_reenrich(");
    expect(query.mock.calls[0][1]).toEqual(["e1", "mustapha"]);
  });

  it("failsClosedWithoutActorOrOnBadId", async () => {
    await expect(requestReenrich("")).rejects.toThrow();
    await expect(requestReenrich("a\nb")).rejects.toThrow();
    delete process.env.ADMIN_USERNAME;
    await expect(requestReenrich("e1")).rejects.toThrow(/ADMIN_USERNAME/);
    expect(query).not.toHaveBeenCalled();
  });

  it("searchIsEscapedBoundAndMin2Chars", async () => {
    expect(escapeLike("50%_\\")).toBe("50\\%\\_\\\\");
    await listCatalog("all", "100%");
    expect(query.mock.calls[0][1]).toContain("%100\\%%");
    expect(query.mock.calls[0][0]).not.toContain("100");
    await expect(listCatalog("all", "a")).rejects.toThrow();
  });

  it("pagesByKeysetAndRejectsForgedCursors", async () => {
    const rows = Array.from({ length: 51 }, (_, i) => ({ id: `e${String(i).padStart(2, "0")}` }));
    query.mockResolvedValueOnce({ rows });
    const page = await listCatalog("all");
    expect(page.rows).toHaveLength(50);
    expect(page.nextCursor).toBe(encodeCursor("e49"));
    await listCatalog("all", undefined, page.nextCursor);
    expect(query.mock.calls[1][1]).toContain("e49");
    await expect(listCatalog("all", undefined, "garbage!!")).rejects.toThrow(/cursor/);
  });
});
