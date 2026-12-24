import type { Reading } from "@/lib/check-defs";
import { getPool } from "@/lib/db";
import { fr, percent, type Check } from "./shared";

const MB = 1024 * 1024;

export const databaseCheck: Check = {
  key: "database",
  async run(): Promise<Reading> {
    const { rows: [r] } = await getPool().query(
      `select pg_database_size(current_database())::bigint as bytes,
              (select count(*) from pg_stat_activity where datname = current_database())::int as conns,
              current_setting('max_connections')::int as max_conns`,
    );
    // Aiven's free plan gives 1 GB; set DB_STORAGE_LIMIT_MB when the plan changes.
    const limitMb = Number(process.env.DB_STORAGE_LIMIT_MB) > 0 ? Number(process.env.DB_STORAGE_LIMIT_MB) : 1024;
    const usedMb = Number(r.bytes) / MB;
    return {
      values: { storage: percent(usedMb, limitMb), connections: percent(r.conns, r.max_conns) },
      detail: `${fr(Math.round(usedMb))} Mo sur ${fr(limitMb)}, ${r.conns} connexions sur ${r.max_conns}`,
    };
  },
};
