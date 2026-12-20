import { Pool, type PoolConfig } from "pg";

// Direct database access as the least-privilege `paname_admin` role (see the
// catalog service's db/admin_role.sql). The role can only read the admin_api
// views and call the status functions, so a compromised panel cannot reach the
// application tables. Everything here runs server-side only.

const MISSING_URL = "ADMIN_DB_URL is not set";

export function buildPoolConfig(env: NodeJS.ProcessEnv = process.env): PoolConfig {
  if (!env.ADMIN_DB_URL) {
    throw new Error(MISSING_URL);
  }

  // The stored ADMIN_DB_URL carries no password; inject ADMIN_DB_PASSWORD at
  // runtime. (Mixing a `connectionString` with a separate `password` field is
  // unreliable in node-postgres, so we build one string.) We never log the URL.
  const url = new URL(env.ADMIN_DB_URL);
  if (env.ADMIN_DB_PASSWORD) {
    url.password = env.ADMIN_DB_PASSWORD;
  }
  url.searchParams.set("application_name", "paname-admin");

  // Aiven requires TLS. When a CA is supplied we pin it (verify-full-equivalent:
  // verify the chain AND the hostname); otherwise still refuse untrusted certs.
  // TLS is only skipped when explicitly disabled (ADMIN_DB_SSL=disable), for a
  // local non-TLS Postgres — never the default, so prod stays TLS-required.
  const ca = env.ADMIN_DB_CA;
  const ssl = env.ADMIN_DB_SSL === "disable"
    ? false
    : ca
      ? { ca, rejectUnauthorized: true }
      : { rejectUnauthorized: true };

  return {
    connectionString: url.toString(),
    max: 3, // tiny pool: the panel is low-traffic
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
    ssl,
  };
}

let pool: Pool | undefined;

/** Lazily-created singleton pool. */
export function getPool(): Pool {
  if (!pool) {
    pool = new Pool(buildPoolConfig());
  }
  return pool;
}
