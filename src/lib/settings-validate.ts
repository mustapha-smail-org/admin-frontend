// Client-safe. Same rules as admin_api.set_runtime_config (V11), plus UI ranges.
export type ConfigType = "DURATION" | "INT" | "BOOL" | "STRING";

const DURATION = /^P(\d+D)?(T(\d+H)?(\d+M)?(\d+(\.\d{1,9})?S)?)?$/;
const RANGES: Record<string, [number, number]> = { "enrichment.batch-size": [1, 50], "enrichment.daily-budget": [0, 500] };

export function validateConfig(key: string, type: ConfigType, value: string): string | undefined {
  if (type === "DURATION") {
    return DURATION.test(value) && !/^PT?$/.test(value) && !/T$/.test(value) ? undefined : "Durée ISO-8601 invalide (ex. PT5M, P1D ; pas de mois).";
  }
  if (type === "INT") {
    if (!/^\d{1,10}$/.test(value) || Number(value) > 2147483647) return "Entier invalide.";
    const r = RANGES[key];
    if (r && (Number(value) < r[0] || Number(value) > r[1])) return `Valeur entre ${r[0]} et ${r[1]}.`;
    return undefined;
  }
  if (type === "BOOL") return value === "true" || value === "false" ? undefined : "true ou false.";
  return undefined;
}

export const MUTE_HOURS = [1, 24, 168] as const;
export const CHECK_KEY = /^[a-z0-9][a-z0-9._-]{0,63}$/;
export type ConfigRow = { key: string; value: string; type: ConfigType; description: string | null; updated_by: string | null; updated_at: Date | null };
export type AlertRow = { check_key: string; status: string; since: Date | null; muted_until: Date | null };
export type AuditRow = { id: string; at: Date; actor: string; action: string; target: string | null; details: unknown };
