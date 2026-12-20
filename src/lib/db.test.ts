import { describe, expect, it } from "vitest";
import { buildPoolConfig } from "@/lib/db";

const BASE = {
  ADMIN_DB_URL: "postgresql://paname_admin@db.example:5432/citypulse",
  ADMIN_DB_PASSWORD: "s3cret",
} as unknown as NodeJS.ProcessEnv;

describe("buildPoolConfig", () => {
  it("throws when ADMIN_DB_URL is missing", () => {
    expect(() => buildPoolConfig({} as NodeJS.ProcessEnv)).toThrow(/ADMIN_DB_URL/);
  });

  it("injects the password and application_name into the connection string and caps the pool", () => {
    const cfg = buildPoolConfig(BASE);
    const url = new URL(cfg.connectionString!);
    expect(url.username).toBe("paname_admin");
    expect(url.password).toBe("s3cret");
    expect(url.searchParams.get("application_name")).toBe("paname-admin");
    expect(cfg.max).toBe(3);
  });

  it("always requires TLS, and pins the CA when supplied", () => {
    const withoutCa = buildPoolConfig(BASE);
    expect(withoutCa.ssl).toMatchObject({ rejectUnauthorized: true });

    const withCa = buildPoolConfig({ ...BASE, ADMIN_DB_CA: "-----BEGIN CERTIFICATE-----" } as NodeJS.ProcessEnv);
    expect(withCa.ssl).toMatchObject({ rejectUnauthorized: true, ca: "-----BEGIN CERTIFICATE-----" });
  });

  it("only skips TLS when explicitly disabled", () => {
    const cfg = buildPoolConfig({ ...BASE, ADMIN_DB_SSL: "disable" } as NodeJS.ProcessEnv);
    expect(cfg.ssl).toBe(false);
  });
});
