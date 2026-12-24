// Client-safe: no database import.
export const TABS = ["problems", "unenriched", "pinned", "hidden", "all"] as const;
export type Tab = (typeof TABS)[number];
export const isTab = (v: unknown): v is Tab => TABS.includes(v as Tab);
export const isEventId = (v: unknown): v is string => typeof v === "string" && /^[^\u0000-\u001f\u007f]{1,150}$/.test(v) && v.trim() === v;

export type CatalogRow = {
  id: string; title: string; venue_name: string | null; start_date: string | null; end_date: string | null;
  live: boolean; inverted_times: boolean; has_coords: boolean; has_image: boolean;
  enrichment_status: "MISSING" | "STALE" | "ENRICHED"; hidden: boolean; pinned_until: string | null;
  override_note?: string | null; enrichment_failures?: number; norm_categories?: string[] | null; rank_score?: number | null; image_url?: string | null;
};
export type CatalogCounts = Record<Tab, number>;
export type AuditEntry = { id: string; at: string; actor: string; action: string; details: Record<string, unknown> };
export type CatalogDetail = CatalogRow & {
  slug: string; zipcode: string | null; arrondissement: number | null; source_url: string | null; source_updated_at: string | null;
  enrichment_model: string | null; enriched_at: string | null; last_attempt_at: string | null; enrichment_failures: number;
  override_note: string | null; public_url?: string | null;
  norm_categories: string[] | null; mood_affinities: string[] | null; social_contexts: string[] | null; semantic_tags: string[] | null;
  image_credit: string | null; energy_level: string | null; environment_fallback: string | null; uniqueness_score: number | null; quality_score: number | null;
  rank_score: number | null; enrichment_version: number | null; history: AuditEntry[];
};

// Gemini's closed category list (catalog-service EnrichmentVocabulary), with a frame colour each.
export const CATEGORY: Record<string, { label: string; color: string }> = {
  CONCERT: { label: "Concert", color: "#123A75" }, CLUBBING: { label: "Clubbing", color: "#3A1F5C" },
  THEATRE: { label: "Théâtre", color: "#5C1F2E" }, DANSE: { label: "Danse", color: "#6A4A12" },
  SPECTACLE: { label: "Spectacle", color: "#5A2A55" }, CINEMA: { label: "Cinéma", color: "#2A2F6B" },
  EXPOSITION: { label: "Exposition", color: "#5B2A4A" }, FESTIVAL: { label: "Festival", color: "#6B2F1E" },
  ATELIER: { label: "Atelier", color: "#1F5A4E" }, CONFERENCE: { label: "Conférence", color: "#22405F" },
  LITTERATURE: { label: "Littérature", color: "#3F3A1C" }, GASTRONOMIE: { label: "Gastronomie", color: "#5A3A1A" },
  MARCHE: { label: "Marché", color: "#7A3A1E" }, SPORT: { label: "Sport", color: "#1E5A33" },
  BIEN_ETRE: { label: "Bien-être", color: "#2D5450" }, VISITE: { label: "Visite", color: "#3A2240" },
  JEUNE_PUBLIC: { label: "Jeune public", color: "#1B4A6B" }, NATURE: { label: "Nature", color: "#244A22" },
  AUTRE: { label: "Autre", color: "#26364D" },
};
export const categoryOf = (cats?: string[] | null) => CATEGORY[cats?.[0] ?? ""] ?? { label: "Non classé", color: "#26364D" };

type Problem = Pick<CatalogRow, "live" | "hidden" | "inverted_times" | "has_coords" | "has_image" | "enrichment_status" | "enrichment_failures" | "override_note">;

// Why an event needs attention, worst first, in plain French.
export function problemReasons(r: Problem): { text: string; bad: boolean }[] {
  const out: { text: string; bad: boolean }[] = [];
  if (r.hidden) out.push({ text: `Masqué du site${r.override_note ? ` : ${r.override_note}` : ""}`, bad: false });
  if (!r.live) out.push({ text: "Terminé", bad: false });
  if ((r.enrichment_failures ?? 0) >= 2) out.push({ text: `Enrichissement invalide ×${r.enrichment_failures}`, bad: true });
  if (r.inverted_times) out.push({ text: "Horaires inversés (fin avant le début)", bad: true });
  if (!r.has_coords) out.push({ text: "Sans coordonnées : absent de la carte", bad: true });
  if (!r.has_image) out.push({ text: "Sans image", bad: false });
  if (r.enrichment_status !== "ENRICHED" && (r.enrichment_failures ?? 0) < 2) out.push({ text: r.enrichment_status === "STALE" ? "Enrichissement à refaire" : "Pas encore enrichi", bad: false });
  return out;
}
