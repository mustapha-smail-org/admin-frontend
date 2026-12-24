import Link from "next/link";
import { Empty, PageHead, Section } from "@/components/ui";
import type { Cached } from "@/lib/audience-cache";
import { withTimeout } from "@/lib/checks";
import { getGaSummary, type GaSummary } from "@/lib/ga";
import { endedPagesWithImpressions, getGscSummary, type GscSummary } from "@/lib/gsc";
import { addDays, detailOf, GSC_DELAY, paris, parseRange, presetFor, previous, published, shortDay, spanText, toPoints, type Range, type Sample } from "@/lib/range";
import { REASON_TEXT, reasonOf } from "@/lib/source-error";
import { Chart } from "./Chart";
import { CompareSwitch, RangeBar } from "./RangeBar";

export const dynamic = "force-dynamic";

type Query = { p?: string; from?: string; to?: string; tab?: string; cmp?: string };
const nf = new Intl.NumberFormat("fr-FR"), one = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const atFmt = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", dateStyle: "short", timeStyle: "short" });
const dayFmt = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", day: "numeric", month: "short", year: "numeric" });
const mmss = (s: number) => `${Math.floor(s / 60)} min ${String(Math.floor(s % 60)).padStart(2, "0")}`;
const NAMES: Record<string, string> = { "(direct)": "Accès direct", "(not set)": "Inconnu", "/": "Accueil", mobile: "Téléphone", desktop: "Ordinateur", tablet: "Tablette", "smart tv": "Télévision" };

function Stat({ label, value, now, before }: { label: string; value: string; now?: number; before?: number }) {
  const change = now !== undefined && before ? Math.round(((now - before) / before) * 100) : undefined;
  return (
    <div>
      <b>{value}</b><span className="text-[13px] text-muted">{label}</span>
      {change !== undefined && <span className={`ms-2 text-[13px] ${change < 0 ? "text-warn" : "text-ok"}`}>{change > 0 ? "+" : change < 0 ? "−" : ""}{Math.abs(change)} %</span>}
    </div>
  );
}

function Shares({ rows }: { rows: { key: string; value: number }[] }) {
  if (!rows.length) return <p className="text-muted">Rien sur cette période.</p>;
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="flex flex-col gap-1">
      {rows.map((r) => (
        <li key={r.key} className="share"><i style={{ width: `${(r.value / max) * 100}%` }} /><span className="truncate">{NAMES[r.key] ?? r.key}</span><span className="text-muted">{nf.format(r.value)}</span></li>
      ))}
    </ul>
  );
}

function Curve({ unit, range, series, today, compare, daily }: { unit: string; range: Range; series: Sample[]; today: string; compare: boolean; daily?: boolean }) {
  const auto = detailOf(range), detail = daily && auto === "hour" ? "day" : auto; // Search Console has no hours
  const per = { hour: "par heure", day: "par jour", week: "par jour, en moyenne sur la semaine" }[detail];
  return (
    <figure className="panel flex flex-col gap-2">
      <figcaption className="flex flex-wrap items-center justify-between gap-3">
        <h2>{unit} {per}</h2>
        <span className="flex items-center gap-3 text-[13px]">Comparer <CompareSwitch on={compare} /></span>
      </figcaption>
      <Chart points={toPoints(series, detail)} unit={`${unit} ${per}`} live={range.to === today && detail === "day"} compare={compare}
        range={presetFor(range, today)?.label ?? spanText(range)} before={spanText(previous(range)) + (range.from === today ? ", à la même heure" : "")} />
    </figure>
  );
}

const Stale = ({ c }: { c: Cached<unknown> }) => (c.stale ? <div className="notice" role="status">La source ne répond plus. Chiffres du {atFmt.format(c.at)}.</div> : null);

function Failed({ name, source, error }: { name: string; source: string; error: unknown }) {
  const reason = reasonOf(error);
  return (
    <Empty icon="plug" title={`${name} ne donne pas ses chiffres`} text={`${REASON_TEXT[reason]}. ${reason === "down" || reason === "quota" ? "Réessayez dans quelques minutes." : "Les étapes de réparation sont dans Connexions."}`}>
      <Link href={`/connections?fix=${source}`} className="btn btn-primary">Voir la connexion</Link>
    </Empty>
  );
}

type View = { range: Range; today: string; compare: boolean };

async function Visits({ range, today, compare }: View) {
  const r = await withTimeout(getGaSummary(range), 8_000).catch((error: unknown) => ({ error }));
  if ("error" in r) return <Failed name="Google Analytics" source="ga" error={r.error} />;
  const ga: GaSummary = r.value, prev = compare ? ga.prev : undefined;
  if (!ga.users && !ga.views) {
    return <Empty icon="chart" title="Pas encore de visites sur cette période" text="Google Analytics est connecté mais n’a rien compté. Essayez une période plus longue."><Link href="/audience?p=90" className="btn btn-primary">Voir 90 jours</Link></Empty>;
  }
  return (
    <>
      <Stale c={r} />
      <div className="kpis">
        <Stat label="visiteurs" value={nf.format(ga.users)} now={ga.users} before={prev?.users} />
        <Stat label="pages vues" value={nf.format(ga.views)} now={ga.views} before={prev?.views} />
        <Stat label="sessions" value={nf.format(ga.sessions)} now={ga.sessions} before={prev?.sessions} />
        <Stat label="engagement moyen" value={mmss(ga.engagementSec)} />
      </div>
      <Curve unit="Visiteurs" range={range} series={ga.series} today={today} compare={compare} />
      <div className="grid gap-8 lg:grid-cols-2">
        <Section id="sources" title="D’où ils viennent"><Shares rows={ga.sources.map((s) => ({ key: s.key, value: s.sessions }))} /></Section>
        <Section id="pages" title="Pages les plus vues"><Shares rows={ga.pages.map((s) => ({ key: s.key, value: s.views }))} /></Section>
        <Section id="devices" title="Appareils"><Shares rows={ga.devices.map((s) => ({ key: s.key, value: s.sessions }))} /></Section>
      </div>
    </>
  );
}

const path = (url: string) => { try { return decodeURIComponent(new URL(url).pathname); } catch { return url; } };

async function Search({ range: asked, today, compare }: View) {
  const range = published(asked, today), last = addDays(today, -GSC_DELAY);
  if (!range) {
    return <Empty icon="clock" title="Google n’a pas encore ces chiffres" text={`Search Console publie avec environ 2 jours de retard. Les derniers disponibles sont ceux du ${shortDay(last).replace(/\.$/, "")}.`}><Link href="/audience?p=7&tab=gsc" className="btn btn-primary">Voir les 7 derniers jours</Link></Empty>;
  }
  const [r, ended] = await Promise.all([
    withTimeout(getGscSummary(range), 8_000).catch((error: unknown) => ({ error })), withTimeout(endedPagesWithImpressions(range), 8_000).catch(() => undefined),
  ]);
  if ("error" in r) return <Failed name="Search Console" source="gsc" error={r.error} />;
  const g: GscSummary = r.value, prev = compare ? g.prev : undefined;
  return (
    <>
      <Stale c={r} />
      {range.to !== asked.to && <p className="text-[13px] text-muted">Google publie avec 2 jours de retard : chiffres jusqu’au {shortDay(range.to).replace(/\.$/, "")}.</p>}
      <div className="kpis">
        <Stat label="clics" value={nf.format(g.clicks)} now={g.clicks} before={prev?.clicks} />
        <Stat label="impressions" value={nf.format(g.impressions)} now={g.impressions} before={prev?.impressions} />
        <Stat label="taux de clic" value={`${one.format(g.ctr * 100)} %`} />
        <Stat label="position moyenne" value={g.impressions ? one.format(g.position) : "–"} />
      </div>
      <Curve unit="Clics" range={range} daily series={g.series} today={today} compare={compare} />
      <div className="grid gap-8 lg:grid-cols-2">
        <Section id="queries" title="Ce qu’ils cherchent"><Shares rows={g.queries.map((q) => ({ key: q.key, value: q.clicks }))} /></Section>
        <Section id="gpages" title="Pages trouvées sur Google"><Shares rows={g.pages.slice(0, 10).map((p) => ({ key: path(p.key), value: p.clicks }))} /></Section>
      </div>
      <Section id="ended" title="Événements terminés encore montrés par Google">
        {!ended && <p className="text-muted">Le catalogue n’a pas répondu.</p>}
        {ended?.length === 0 && <p className="text-muted">Aucun sur cette période.</p>}
        {!!ended?.length && (
          <ul className="list">
            {ended.map((e) => (
              <li key={e.slug} className="item">
                <span className="flex-1 truncate">{e.title}</span>
                <span className="hidden text-[13px] text-muted sm:inline">{e.end_date ? `fini le ${dayFmt.format(new Date(e.end_date))}` : "date inconnue"}</span>
                <span className="whitespace-nowrap">{nf.format(e.impressions)} vues</span>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </>
  );
}

export default async function AudiencePage({ searchParams }: { searchParams: Promise<Query> }) {
  const q = await searchParams, today = paris().date;
  const range = parseRange(q, today), gsc = q.tab === "gsc", compare = q.cmp !== "0";
  const href = (tab: boolean) => `/audience?${new URLSearchParams({ ...(q.p && { p: q.p }), ...(q.from && q.to && { from: q.from, to: q.to }), ...(tab && { tab: "gsc" }), ...(!compare && { cmp: "0" }) })}`;
  return (
    <div className="flex flex-col gap-6">
      <PageHead title="Audience" text={`${spanText(range)}, heure de Paris`}>
        <RangeBar range={range} today={today} compare={compare} source={gsc ? "gsc" : "ga"} />
      </PageHead>
      <nav aria-label="Source" className="tabs">
        <Link href={href(false)} aria-current={gsc ? undefined : "page"}>Visites</Link>
        <Link href={href(true)} aria-current={gsc ? "page" : undefined}>Recherche Google</Link>
      </nav>
      {await (gsc ? Search : Visits)({ range, today, compare })}
    </div>
  );
}
