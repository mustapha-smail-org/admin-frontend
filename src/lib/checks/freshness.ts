import { catalogHealth } from "@/lib/ops";
import { ageHours, fr, type Check } from ".";

export const freshnessCheck: Check = {
  key: "freshness",
  label: "Fraîcheur du catalogue",
  rule: "donnée source la plus récente de moins de 48 h et plus de 1 000 événements en ligne",
  async run() {
    const h = await catalogHealth();
    if (!h.newest_source_update) return { status: "red", value: "aucune mise à jour" };
    const age = ageHours(h.newest_source_update);
    return {
      status: age < 48 && h.live_events > 1000 ? "green" : "red",
      value: `il y a ${Math.floor(age)} h`,
      detail: `${fr(h.live_events)} événements en ligne`,
    };
  },
};
