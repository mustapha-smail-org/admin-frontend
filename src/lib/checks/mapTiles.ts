import type { Check } from ".";

const TILE = "https://a.basemaps.cartocdn.com/light_all/12/2074/1409.png";

export const mapTilesCheck: Check = {
  key: "mapTiles",
  label: "Fonds de carte",
  rule: "la tuile test n’est pas l’image filigranée « clé requise » de CARTO",
  async run() {
    const res = await fetch(`${TILE}?key=${encodeURIComponent(process.env.CARTO_API_KEY ?? "")}`, {
      headers: { referer: "https://panamespot.fr/" },
      signal: AbortSignal.timeout(5_000),
    });
    await res.body?.cancel();
    if (!res.ok) return { status: "red", value: `HTTP ${res.status}` };
    // CARTO serves a watermarked tile (etag "wm-…") when the key is missing or refused.
    const watermarked = (res.headers.get("etag") ?? "").replace(/^W\//, "").startsWith('"wm-');
    return watermarked ? { status: "red", value: "CLÉ REQUISE", detail: "tuile filigranée" } : { status: "green", value: "OK" };
  },
};
