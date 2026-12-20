import { describe, expect, it } from "vitest";
import { assertStartupConfig } from "@/lib/config";

const OK = { SESSION_SECRET: "k".repeat(32), SESSION_GENERATION: "1", ADMIN_USERNAME: "owner", ADMIN_PASSWORD_HASH: "scrypt:a:b", ADMIN_TOTP_SECRET: "JBSWY3DPEHPK3PXP" };

describe("assertStartupConfig", () => {
  it("rejectsShortSecretAtStartup", () => {
    expect(() => assertStartupConfig({ ...OK, SESSION_SECRET: "k".repeat(31) })).toThrow(/SESSION_SECRET/);
    expect(() => assertStartupConfig({ ...OK, SESSION_SECRET: undefined })).toThrow(/SESSION_SECRET/);
  });

  it("requires the login secrets and accepts a full config", () => {
    expect(() => assertStartupConfig({ ...OK, ADMIN_TOTP_SECRET: "" })).toThrow(/ADMIN_TOTP_SECRET/);
    expect(() => assertStartupConfig({ ...OK, ADMIN_USERNAME: undefined })).toThrow(/ADMIN_USERNAME/);
    expect(() => assertStartupConfig(OK)).not.toThrow();
  });
});
