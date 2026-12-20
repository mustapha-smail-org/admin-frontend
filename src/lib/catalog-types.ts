// Client-safe: no database import.
export const TABS = ["problems", "unenriched", "pinned", "hidden", "all"] as const;
export type Tab = (typeof TABS)[number];
export const isTab = (v: unknown): v is Tab => TABS.includes(v as Tab);
export const isEventId = (v: unknown): v is string => typeof v === "string" && /^[^\u0000-\u001f\u007f]{1,150}$/.test(v) && v.trim() === v;

export type CatalogRow = {
  id: string; title: string; venue_name: string | null; start_date: string | null; end_date: string | null;
  live: boolean; inverted_times: boolean; has_coords: boolean; has_image: boolean;
  enrichment_status: "MISSING" | "STALE" | "ENRICHED"; hidden: boolean; pinned_until: string | null;
};
export type CatalogCounts = Record<Tab, number>;
export type AuditEntry = { id: string; at: string; actor: string; action: string; details: Record<string, unknown> };
export type CatalogDetail = CatalogRow & {
  slug: string; zipcode: string | null; arrondissement: number | null; source_url: string | null; source_updated_at: string | null;
  enrichment_model: string | null; enriched_at: string | null; last_attempt_at: string | null; enrichment_failures: number;
  override_note: string | null; public_url?: string | null;
  norm_categories: string[] | null; mood_affinities: string[] | null; social_contexts: string[] | null; semantic_tags: string[] | null;
  energy_level: string | null; environment_fallback: string | null; uniqueness_score: number | null; quality_score: number | null;
  rank_score: number | null; enrichment_version: number | null; history: AuditEntry[];
};
