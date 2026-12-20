// Client-safe: no database import.
export const KINDS = ["feedback", "report"] as const;
export const STATUSES = ["OPEN", "IN_REVIEW", "RESOLVED", "DISMISSED"] as const;
export type Kind = (typeof KINDS)[number];
export type Status = (typeof STATUSES)[number];

export type InboxRow = {
  id: string; type: string; status: Status; excerpt: string; created_at: Date;
  event_slug?: string | null; event_title?: string | null;
};

export const isKind = (v: unknown): v is Kind => KINDS.includes(v as Kind);
export const isStatus = (v: unknown): v is Status => STATUSES.includes(v as Status);
export const isId = (v: unknown): v is string => typeof v === "string" && /^[0-9]{1,18}$/.test(v);
