import type { Reason } from "@/lib/source-error";

// Client-safe.
export const CONNECTIONS = {
  ga: "Google Analytics", gsc: "Google Search Console", telegram: "Telegram", carto: "CARTO, fonds de carte", database: "Base Postgres", site: "Site public",
} as const;
export type ConnectionKey = keyof typeof CONNECTIONS;
export const isConnection = (v: unknown): v is ConnectionKey => typeof v === "string" && Object.hasOwn(CONNECTIONS, v);
export type Connection = { key: ConnectionKey; ok: boolean; detail: string; reason?: Reason };
