// Prints an ADMIN_PASSWORD_HASH. Usage: read -rs P && printf %s "$P" | node scripts/hash-password.mjs
import { randomBytes, scryptSync } from "node:crypto";
import { fileURLToPath } from "node:url";

// Keep in sync with src/lib/auth.ts.
export const SCRYPT = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

export function hashPassword(password) {
  const salt = randomBytes(16);
  return `scrypt:${salt.toString("base64url")}:${scryptSync(password, salt, 64, SCRYPT).toString("base64url")}`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const chunks = [];
  for await (const c of process.stdin) chunks.push(c);
  const password = Buffer.concat(chunks).toString("utf8").replace(/\r?\n$/, "");
  if (password.length < 12) {
    console.error("password must be at least 12 characters");
    process.exit(1);
  }
  console.log(hashPassword(password));
}
