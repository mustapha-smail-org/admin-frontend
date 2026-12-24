import { probe } from "@/lib/checks/publicApi";

export type HomeEvent = { id: string; slug: string; title: string; venue: string | null; startAt: string | null; image: string | null; rank: number | null };
export type HomePreview = { hero?: HomeEvent; selection: HomeEvent[] };
type Summary = { id: string; slug: string; title: string; venue: string | null; startAt: string | null; imageUrl: string | null; enrichment: { rankScore: number | null } | null };

const toHome = (e: Summary): HomeEvent => ({
  id: e.id, slug: e.slug, title: e.title, venue: e.venue, startAt: e.startAt, image: e.imageUrl || null, rank: e.enrichment?.rankScore ?? null,
});

// Same rules as frontend/src/app/page.tsx: the hero is today's best event with an image
// (else today's best, else the week's), the selection is the week's best four without it.
export function pickHome(today: HomeEvent[], week: HomeEvent[]): HomePreview {
  const pick = (l: HomeEvent[]) => l.find((e) => e.image) ?? l[0];
  const hero = pick(today) ?? pick(week);
  return { hero, selection: week.filter((e) => e.id !== hero?.id).slice(0, 4) };
}

async function events(period: "TODAY" | "THIS_WEEK", limit: number): Promise<HomeEvent[]> {
  const res = await probe(`/api/events?${new URLSearchParams({ period, sort: "RELEVANCE", limit: String(limit) })}`);
  if (!res.ok) throw new Error(`public api ${res.status}`);
  return ((await res.json()) as { items: Summary[] }).items.map(toHome);
}

// Read through the public site, so the preview is exactly what visitors get (cache included).
export async function homePreview(): Promise<HomePreview> {
  const [today, week] = await Promise.all([events("TODAY", 6), events("THIS_WEEK", 12)]);
  return pickHome(today, week);
}

let hero: { at: number; value: HomeEvent | undefined } | undefined;
// For the login page, which anyone can open: at most one read of the site every 10 min.
export async function cachedHero(): Promise<HomeEvent | undefined> {
  if (!hero || Date.now() - hero.at > 600_000) {
    hero = { at: Date.now(), value: hero?.value };
    hero.value = (await homePreview().catch(() => undefined))?.hero ?? hero.value;
  }
  return hero.value;
}
