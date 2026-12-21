import { catalogHealth } from "@/lib/ops";
import { pct, type Check } from ".";

export const dataQualityCheck: Check = {
  key: "dataQuality",
  label: "Qualité des données",
  rule: "aucun horaire inversé, moins de 5 % d’événements sans coordonnées",
  async run() {
    const h = await catalogHealth();
    const noCoords = h.live_events ? h.live_no_coords / h.live_events : 0;
    return {
      status: h.inverted_display_times === 0 && noCoords < 0.05 ? "green" : "red",
      value: `${h.inverted_display_times + h.live_no_coords} problèmes`,
      detail: `${h.inverted_display_times} horaires inversés · ${pct(noCoords)} sans coordonnées`,
    };
  },
};
