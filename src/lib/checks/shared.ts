import type { Reading } from "@/lib/check-defs";

// Apart from index.ts, which imports every check: a check importing it back would crash at load.
// A check only measures; check-defs.ts turns the reading into a level with the saved thresholds.
export type Check = { key: string; run(): Promise<Reading> };

export const HOUR = 3_600_000;
export const ageHours = (at: Date | string) => (Date.now() - new Date(at).getTime()) / HOUR;
export const percent = (part: number, total: number) => (total ? (part / total) * 100 : 0);
export const fr = (n: number) => n.toLocaleString("fr-FR");
