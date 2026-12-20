import { afterEach, describe, expect, it, vi } from "vitest";
import { notify } from "@/lib/telegram";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("notify", () => {
  it("posts to sendMessage with a timeout", async () => {
    vi.stubEnv("TELEGRAM_BOT_TOKEN", "123:abc");
    vi.stubEnv("TELEGRAM_CHAT_ID", "42");
    const fetchMock = vi.fn(async () => new Response("{}"));
    vi.stubGlobal("fetch", fetchMock);
    await notify("hello");
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.telegram.org/bot123:abc/sendMessage");
    expect(JSON.parse(init.body as string)).toMatchObject({ chat_id: "42", text: "hello" });
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("never throws and never logs the token", async () => {
    vi.stubEnv("TELEGRAM_BOT_TOKEN", "123:secret-token");
    vi.stubEnv("TELEGRAM_CHAT_ID", "42");
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("boom https://api.telegram.org/bot123:secret-token"); }));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(notify("x")).resolves.toBeUndefined();
    expect(JSON.stringify(log.mock.calls)).not.toContain("secret-token");
  });
});
