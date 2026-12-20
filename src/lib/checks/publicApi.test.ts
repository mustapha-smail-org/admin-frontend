import { afterEach, describe, expect, it, vi } from "vitest";
import { probe, publicApiCheck } from "@/lib/checks/publicApi";

const metrics = (total: number, s5xx = 0, s429 = 0) =>
  [
    `http_server_requests_seconds_count{status="200",uri="/api/events"} ${total - s5xx - s429}`,
    `http_server_requests_seconds_count{status="503",uri="/api/events"} ${s5xx}`,
    `http_server_requests_seconds_count{status="429",uri="/api/events"} ${s429}`,
    `http_server_requests_seconds_count{status="200",uri="/actuator/health"} 9999`,
  ].join("\n");

function stubFetch(site: () => Response | Promise<Response>, gateway?: () => Response) {
  vi.stubGlobal("fetch", vi.fn(async (url: URL | string) => (String(url).includes("metrics") ? gateway!() : site())));
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("probe", () => {
  it("throws without PUBLIC_SITE_URL", async () => {
    vi.stubEnv("PUBLIC_SITE_URL", "");
    await expect(probe("/x")).rejects.toThrow(/PUBLIC_SITE_URL/);
  });

  it("maps a refused connection to a network-error response, but rethrows a timeout", async () => {
    vi.stubEnv("PUBLIC_SITE_URL", "https://panamespot.fr");
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("refused"); }));
    expect((await probe("/x")).status).toBe(0);
    vi.stubGlobal("fetch", vi.fn(async () => { throw new DOMException("slow", "TimeoutError"); }));
    await expect(probe("/x")).rejects.toThrow("slow");
  });
});

describe("publicApiCheck", () => {
  it("without gateway metrics: green on a fast 200, red on 500, red when unreachable", async () => {
    vi.stubEnv("PUBLIC_SITE_URL", "https://panamespot.fr");
    vi.stubEnv("GATEWAY_METRICS_URL", "");
    stubFetch(() => new Response("[]"));
    const ok = await publicApiCheck.run();
    expect(ok.status).toBe("green");
    expect(ok.detail).toBe("métriques passerelle indisponibles");
    stubFetch(() => new Response("boom", { status: 500 }));
    expect((await publicApiCheck.run()).status).toBe("red");
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("refused"); }));
    expect((await publicApiCheck.run()).value).toMatch(/^injoignable en/);
  });

  it("red when the probe takes 2 s or more", async () => {
    vi.stubEnv("PUBLIC_SITE_URL", "https://panamespot.fr");
    vi.stubEnv("GATEWAY_METRICS_URL", "");
    vi.useFakeTimers();
    stubFetch(() => new Promise<Response>((r) => setTimeout(() => r(new Response("[]")), 2_100)));
    const pending = publicApiCheck.run();
    await vi.advanceTimersByTimeAsync(2_100);
    expect((await pending).status).toBe("red");
  });

  it("gateway deltas: first reading has no baseline, then 5xx rate and 429 drive the status", async () => {
    vi.stubEnv("PUBLIC_SITE_URL", "https://panamespot.fr");
    vi.stubEnv("GATEWAY_METRICS_URL", "http://gw/metrics");
    let body = metrics(1000);
    stubFetch(() => new Response("[]"), () => new Response(body));
    expect((await publicApiCheck.run()).detail).toBe("métriques passerelle indisponibles");

    body = metrics(1100); // +100 requests, none failing
    const ok = await publicApiCheck.run();
    expect(ok.status).toBe("green");
    expect(ok.value).toBe("100.0 % ok");

    body = metrics(1200, 5); // 5 of 200 new requests failed: 2.5 %
    expect((await publicApiCheck.run()).status).toBe("red");

    body = metrics(50); // counter went backwards: gateway restarted, history dropped
    expect((await publicApiCheck.run()).detail).toBe("métriques passerelle indisponibles");

    body = metrics(150, 0, 2);
    const limited = await publicApiCheck.run();
    expect(limited.status).toBe("red");
    expect(limited.detail).toContain("2 réponses 429");
  });

  it("gateway metrics endpoint failing falls back to the probe alone", async () => {
    vi.stubEnv("PUBLIC_SITE_URL", "https://panamespot.fr");
    vi.stubEnv("GATEWAY_METRICS_URL", "http://gw/metrics");
    stubFetch(() => new Response("[]"), () => new Response("nope", { status: 500 }));
    expect((await publicApiCheck.run()).status).toBe("green");
  });
});
