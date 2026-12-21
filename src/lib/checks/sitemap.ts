import { getPool } from "@/lib/db";
import { catalogHealth } from "@/lib/ops";
import { fr, type Check } from ".";
import { probe } from "./publicApi";

export const sitemapCheck: Check = {
  key: "sitemap",
  label: "Sitemap",
  rule: "réponse 200, au moins 80 % des événements en ligne, aucun événement terminé",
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
      // The public sitemap is cached up to ~2 h; events that ended since are not its fault.
      getPool().query(
        `select count(*)::int as n from admin_api.events_v
         where slug = any($1) and not live and coalesce(end_date, start_date) < now() - interval '3 hours'`,
        [slugs],
      ),
    ]);
    const ok = locs >= 100 && slugs.length >= 0.8 * health.live_events && ended.n === 0;
    return {
      status: ok ? "green" : "red",
      value: `${fr(slugs.length)} / ${fr(health.live_events)}`,
      detail: `${fr(locs)} URL · ${ended.n} terminés`,
    };
  },
};
