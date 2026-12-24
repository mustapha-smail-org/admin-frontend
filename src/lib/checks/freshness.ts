import type { Reading } from "@/lib/check-defs";
import { catalogHealth } from "@/lib/ops";
import { ageHours, fr, type Check } from "./shared";

export const freshnessCheck: Check = {
  key: "freshness",
  async run(): Promise<Reading> {
    const h = await catalogHealth();
    if (!h.newest_source_update) return { values: { live: h.live_events }, fail: "aucune mise à jour" };
    const values = { age: Math.floor(ageHours(h.newest_source_update)), live: h.live_events };
    const online = `${fr(h.live_events)} événements en ligne`;
    return h.live_events <= 1000 ? { values, fail: online } : { values, detail: online };
  },
};
