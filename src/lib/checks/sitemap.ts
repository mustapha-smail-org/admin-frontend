import { getPool } from "@/lib/db";
import { catalogHealth } from "@/lib/ops";
import { fr, type Check } from ".";
import { probe } from "./publicApi";

export const sitemapCheck: Check = {
  key: "sitemap",
  label: "Sitemap",
  async run() {
    const res = await probe("/sitemap.xml");
    if (!res.ok) return { status: "red", value: res.status ? `HTTP ${res.status}` : "injoignable" };
    const xml = await res.text();
    const locs = xml.match(/<loc>/g)?.length ?? 0;
    const slugs = [...xml.matchAll(/\/events\/([^<]+)<\/loc>/g)].map((m) => {
      try { return decodeURIComponent(m[1]); } catch { return m[1]; }
    });
    const [health, { rows: [ended] }] = await Promise.all([
      catalogHealth(),
      getPool().query("select count(*)::int as n from admin_api.events_v where slug = any($1) and not live", [slugs]),
    ]);
    const ok = locs >= 100 && slugs.length >= 0.8 * health.live_events && ended.n === 0;
    return {
      status: ok ? "green" : "red",
      value: `${fr(slugs.length)} / ${fr(health.live_events)}`,
      detail: `${fr(locs)} URL · ${ended.n} terminés`,
    };
  },
};
