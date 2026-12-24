import type { Reading } from "@/lib/check-defs";
import { catalogHealth } from "@/lib/ops";
import { percent, type Check } from "./shared";

export const dataQualityCheck: Check = {
  key: "dataQuality",
  async run(): Promise<Reading> {
    const h = await catalogHealth();
    return { values: { inverted: h.inverted_display_times, noCoords: percent(h.live_no_coords, h.live_events) }, detail: `${h.live_no_image} sans image` };
  },
};
