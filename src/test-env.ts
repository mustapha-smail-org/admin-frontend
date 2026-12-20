import { Secret, TOTP } from "otpauth";
import { hashPassword } from "../scripts/hash-password.mjs";

export const TEST_PASSWORD = "correct horse battery staple";
export const TEST_TOTP_SECRET = new Secret({ size: 20 }).base32;
export const totpAt = (ms: number) => new TOTP({ secret: Secret.fromBase32(TEST_TOTP_SECRET) }).generate({ timestamp: ms });

export function setTestEnv(): void {
  process.env.SESSION_SECRET = "s".repeat(32);
  process.env.SESSION_GENERATION = "1";
  process.env.ADMIN_PASSWORD_HASH = hashPassword(TEST_PASSWORD);
  process.env.ADMIN_TOTP_SECRET = TEST_TOTP_SECRET;
}
