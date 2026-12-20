const REQUIRED = ["SESSION_GENERATION", "ADMIN_USERNAME", "ADMIN_PASSWORD_HASH", "ADMIN_TOTP_SECRET"] as const;

export function assertStartupConfig(env: Record<string, string | undefined>): void {
  if (Buffer.byteLength(env.SESSION_SECRET ?? "") < 32) throw new Error("SESSION_SECRET must be at least 32 bytes");
  const missing = REQUIRED.filter((k) => !env[k]);
  if (missing.length) throw new Error(`missing env: ${missing.join(", ")}`);
}
