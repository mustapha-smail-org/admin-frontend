import { describe, expect, it } from "vitest";
import { googleError, reasonOf } from "@/lib/source-error";

const body = (status: number, error: object) => new Response(JSON.stringify({ error }), { status });

describe("source errors", () => {
  it("tellsApiDisabledFromNoAccess", async () => {
    expect((await googleError("GSC", body(403, { errors: [{ reason: "accessNotConfigured" }] }))).reason).toBe("disabled");
    expect((await googleError("GA", body(403, { details: [{ reason: "SERVICE_DISABLED" }] }))).reason).toBe("disabled");
    expect((await googleError("GSC", body(403, { errors: [{ reason: "forbidden" }] }))).reason).toBe("denied");
    expect((await googleError("GSC", body(403, { errors: [{ reason: "quotaExceeded" }] }))).reason).toBe("quota");
    expect((await googleError("GSC", new Response("html", { status: 401 }))).reason).toBe("auth");
    expect((await googleError("GSC", new Response("", { status: 500 }))).message).toBe("GSC 500");
  });

  it("namesTheOtherFailures", () => {
    expect(reasonOf(new Error("GSC_SITE_URL is not set"))).toBe("config");
    expect(reasonOf(new Error("invalid_grant: account not found"))).toBe("auth");
    expect(reasonOf(new DOMException("slow", "TimeoutError"))).toBe("down");
    expect(reasonOf("x")).toBe("down");
  });
});
