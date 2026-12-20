import { describe, expect, it } from "vitest";
import { buildGaConfig } from "@/lib/ga";

const SA = JSON.stringify({ client_email: "sa@proj.iam.gserviceaccount.com", private_key: "-----BEGIN PRIVATE KEY-----\nx\n-----END PRIVATE KEY-----\n" });

describe("buildGaConfig", () => {
  it("parses the property id and inline service-account JSON", () => {
    const cfg = buildGaConfig({ GA_PROPERTY_ID: "123456789", GA_SA_CREDENTIALS: SA } as unknown as NodeJS.ProcessEnv);
    expect(cfg.propertyId).toBe("123456789");
    expect(cfg.clientEmail).toBe("sa@proj.iam.gserviceaccount.com");
    expect(cfg.privateKey).toContain("BEGIN PRIVATE KEY");
  });

  it("throws when the property id is missing", () => {
    expect(() => buildGaConfig({ GA_SA_CREDENTIALS: SA } as unknown as NodeJS.ProcessEnv)).toThrow(/GA_PROPERTY_ID/);
  });

  it("throws when credentials are absent", () => {
    expect(() => buildGaConfig({ GA_PROPERTY_ID: "1" } as unknown as NodeJS.ProcessEnv)).toThrow(/service account/);
  });

  it("throws on malformed JSON", () => {
    expect(() => buildGaConfig({ GA_PROPERTY_ID: "1", GA_SA_CREDENTIALS: "{not json" } as unknown as NodeJS.ProcessEnv)).toThrow(/valid JSON/);
  });

  it("throws when the JSON lacks client_email / private_key", () => {
    expect(() => buildGaConfig({ GA_PROPERTY_ID: "1", GA_SA_CREDENTIALS: "{}" } as unknown as NodeJS.ProcessEnv)).toThrow(/missing client_email/);
  });
});
