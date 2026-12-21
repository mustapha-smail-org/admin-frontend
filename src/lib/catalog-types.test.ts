import { describe, expect, it } from "vitest";
import { categoryOf, problemReasons } from "@/lib/catalog-types";

const ok = { live: true, hidden: false, inverted_times: false, has_coords: true, has_image: true, enrichment_status: "ENRICHED" as const, enrichment_failures: 0, override_note: null };

describe("catalog types", () => {
  it("listsProblemsWorstFirst", () => {
    expect(problemReasons(ok)).toEqual([]);
    expect(problemReasons({ ...ok, has_image: false, enrichment_failures: 3, enrichment_status: "MISSING" }).map((p) => p.text))
      .toEqual(["Enrichissement invalide ×3", "Sans image"]);
    expect(problemReasons({ ...ok, hidden: true, override_note: "annulé", live: false })[0]).toEqual({ text: "Masqué du site : annulé", bad: false });
    expect(problemReasons({ ...ok, enrichment_status: "STALE" })[0].text).toBe("Enrichissement à refaire");
  });

  it("mapsCategories", () => {
    expect(categoryOf(["CINEMA", "NATURE"]).label).toBe("Cinéma");
    expect(categoryOf(null).label).toBe("Non classé");
    expect(categoryOf(["???"]).label).toBe("Non classé");
  });
});
