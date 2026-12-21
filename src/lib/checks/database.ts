import { getPool } from "@/lib/db";
import { fr, pct, type Check } from ".";

const MB = 1024 * 1024;

export const databaseCheck: Check = {
  key: "database",
  label: "Base de données",
  rule: "stockage et connexions sous 80 % de la limite",
  async run() {
    const { rows: [r] } = await getPool().query(
      `select pg_database_size(current_database())::bigint as bytes,
              (select count(*) from pg_stat_activity where datname = current_database())::int as conns,
              current_setting('max_connections')::int as max_conns`,
    );
    // Aiven's free plan gives 1 GB; set DB_STORAGE_LIMIT_MB when the plan changes.
    const limitMb = Number(process.env.DB_STORAGE_LIMIT_MB) > 0 ? Number(process.env.DB_STORAGE_LIMIT_MB) : 1024;
    const usedMb = Number(r.bytes) / MB;
    const storage = usedMb / limitMb, conns = r.conns / r.max_conns;
    return {
      status: storage < 0.8 && conns < 0.8 ? "green" : "red",
      value: `${fr(Math.round(usedMb))} Mo sur ${fr(limitMb)} Mo`,
      detail: `${r.conns} connexions sur ${r.max_conns}, stockage ${pct(storage)}`,
    };
  },
};
