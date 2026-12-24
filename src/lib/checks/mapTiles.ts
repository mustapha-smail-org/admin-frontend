import type { Reading } from "@/lib/check-defs";
import type { Check } from "./shared";

const TILE = "https://a.basemaps.cartocdn.com/light_all/12/2074/1409.png";

export const mapTilesCheck: Check = {
  key: "mapTiles",
  async run(): Promise<Reading> {
    const res = await fetch(`${TILE}?key=${encodeURIComponent(process.env.CARTO_API_KEY ?? "")}`, {
      headers: { referer: "https://panamespot.fr/" },
      signal: AbortSignal.timeout(5_000),
    });
    await res.body?.cancel();
    if (!res.ok) return { values: {}, fail: `HTTP ${res.status}` };
    // CARTO serves a watermarked tile (etag "wm-…") when the key is missing or refused.
    const watermarked = (res.headers.get("etag") ?? "").replace(/^W\//, "").startsWith('"wm-');
    return watermarked ? { values: {}, fail: "clé requise", detail: "CARTO renvoie une image filigranée" } : { values: {} };
  },
};
