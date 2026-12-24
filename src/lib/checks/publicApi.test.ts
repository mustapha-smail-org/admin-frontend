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
  delete (globalThis as { __gateway?: unknown }).__gateway;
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
  it("measuresTheAnswerAndFailsOnErrors", async () => {
    vi.stubEnv("PUBLIC_SITE_URL", "https://panamespot.fr");
    vi.stubEnv("GATEWAY_METRICS_URL", "");
    stubFetch(() => new Response("[]"));
    const ok = await publicApiCheck.run();
    expect(ok).toMatchObject({ values: { response: expect.any(Number) }, detail: "métriques passerelle indisponibles" });
    expect(ok.fail).toBeUndefined();
    stubFetch(() => new Response("boom", { status: 500 }));
    expect((await publicApiCheck.run()).fail).toBe("HTTP 500");
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("refused"); }));
    expect((await publicApiCheck.run()).fail).toBe("injoignable");
    vi.stubGlobal("fetch", vi.fn(async () => { throw new DOMException("slow", "TimeoutError"); }));
    expect((await publicApiCheck.run()).values).toEqual({ response: 10 });
  });

  it("gatewayDeltasGiveASuccessRate", async () => {
    vi.stubEnv("PUBLIC_SITE_URL", "https://panamespot.fr");
    vi.stubEnv("GATEWAY_METRICS_URL", "http://gw/metrics");
    let body = metrics(1000);
    stubFetch(() => new Response("[]"), () => new Response(body));
    expect((await publicApiCheck.run()).detail).toBe("métriques passerelle indisponibles"); // no baseline yet

    body = metrics(1010, 1); // too few requests to judge
    expect((await publicApiCheck.run()).values.success).toBeUndefined();

    body = metrics(1200, 5, 40); // 5 failures of 200; rate limiting is not a failure
    const r = await publicApiCheck.run();
    expect(r.values.success).toBe(97.5);
    expect(r.detail).toBe("5 erreurs sur 200 requêtes en 1 h");
    expect(r.facts).toContainEqual(["Refusées : trop de requêtes d’un même visiteur (429)", "40"]);

    body = metrics(50); // counter went backwards: gateway restarted, history dropped
    expect((await publicApiCheck.run()).detail).toBe("métriques passerelle indisponibles");

    stubFetch(() => new Response("[]"), () => new Response("nope", { status: 500 }));
    expect((await publicApiCheck.run()).fail).toBeUndefined();
  });

  it("factsSayWhyAndWhenRequestsFailed", async () => {
    vi.stubEnv("PUBLIC_SITE_URL", "https://panamespot.fr");
    vi.stubEnv("GATEWAY_METRICS_URL", "http://gw/metrics");
    vi.useFakeTimers({ toFake: ["Date"] });
    const breaker = (failed: number, blocked: number, open: number) => [
      `resilience4j_circuitbreaker_calls_seconds_count{kind="failed",name="catalog"} ${failed}`,
      `resilience4j_circuitbreaker_calls_seconds_count{kind="successful",name="catalog"} 9999`,
      `resilience4j_circuitbreaker_not_permitted_calls_total{kind="not_permitted",name="catalog"} ${blocked}`,
      `resilience4j_circuitbreaker_state{name="catalog",state="open"} ${open}.0`,
    ].join("\n");
    let body = "";
    stubFetch(() => new Response("[]"), () => new Response(body));
    const at = (time: string, text: string) => { vi.setSystemTime(new Date(`2026-12-24T${time}Z`)); body = text; return publicApiCheck.run(); };

    await at("17:00:00", `${metrics(5000)}\n${breaker(100, 50, 0)}`);
    const down = await at("17:15:00", `${metrics(5100, 24)}\n${breaker(110, 64, 1)}`);
    expect(down.facts).toEqual([
      ["Catalogue injoignable, trop lent ou en erreur", "10"],
      ["Refusées par la passerelle, pour laisser le catalogue souffler", "14"],
      ["Moment des erreurs", "24 entre 18:00 et 18:15"],
      ["En ce moment", "la passerelle bloque les appels au catalogue"],
    ]);
    const later = await at("17:30:00", `${metrics(5300, 24)}\n${breaker(110, 64, 0)}`);
    expect(later.facts).toContainEqual(["Moment des erreurs", "24 entre 18:00 et 18:15"]);
    expect(later.facts).toContainEqual(["En ce moment", "la passerelle laisse passer les appels"]);
    const calm = await at("19:00:00", `${metrics(5400, 24)}\n${breaker(110, 64, 0)}`);
    expect(calm.facts).toEqual([]);
  });
});
