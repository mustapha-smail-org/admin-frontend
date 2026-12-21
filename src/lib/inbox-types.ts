// Client-safe: no database import.
export const KINDS = ["feedback", "report"] as const;
export const STATUSES = ["OPEN", "IN_REVIEW", "RESOLVED", "DISMISSED"] as const;
export type Kind = (typeof KINDS)[number];
export type Status = (typeof STATUSES)[number];

export type InboxRow = {
  id: string; type: string; status: Status; excerpt: string; created_at: Date;
  event_id?: string | null; event_slug?: string | null; event_title?: string | null;
};

// Mirrors the public site's form choices (frontend FeedbackType / EventReportType).
export const TYPES = {
  feedback: ["GENERAL", "BUG", "CONTENT"],
  report: ["INCORRECT_INFORMATION", "EVENT_CANCELLED", "BROKEN_LINK", "INAPPROPRIATE_CONTENT"],
} as const satisfies Record<Kind, readonly string[]>;
export const TYPE_LABEL: Record<string, string> = {
  GENERAL: "Général", BUG: "Bug", CONTENT: "Contenu",
  INCORRECT_INFORMATION: "Info incorrecte", EVENT_CANCELLED: "Annulé", BROKEN_LINK: "Lien cassé", INAPPROPRIATE_CONTENT: "Contenu inapproprié",
};
export const isType = (kind: Kind, v: unknown): v is string => (TYPES[kind] as readonly string[]).includes(v as string);

export const isKind = (v: unknown): v is Kind => KINDS.includes(v as Kind);
export const isStatus = (v: unknown): v is Status => STATUSES.includes(v as Status);
export const isId = (v: unknown): v is string => typeof v === "string" && /^[0-9]{1,18}$/.test(v);
