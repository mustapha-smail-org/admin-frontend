import type { Reading } from "@/lib/check-defs";
import { getPool } from "@/lib/db";
import { catalogHealth } from "@/lib/ops";
import { fr, percent, type Check } from "./shared";
import { probe } from "./publicApi";

export const sitemapCheck: Check = {
  key: "sitemap",
  async run(): Promise<Reading> {
    const res = await probe("/sitemap.xml");
    if (!res.ok) return { values: {}, fail: res.status ? `HTTP ${res.status}` : "injoignable" };
    const xml = await res.text();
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
    return {
      values: { coverage: health.live_events ? Math.min(100, percent(slugs.length, health.live_events)) : 100, ended: ended.n },
      detail: `${fr(slugs.length)} fiches pour ${fr(health.live_events)} événements en ligne`,
    };
  },
};
