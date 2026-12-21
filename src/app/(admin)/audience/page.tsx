import Link from "next/link";
import { LineChart } from "@/components/charts/LineChart";
import { parsePeriod } from "@/lib/audience-cache";
import { withTimeout } from "@/lib/checks";
import { getGaSummary } from "@/lib/ga";
import { endedPagesWithImpressions, getGscSummary } from "@/lib/gsc";
import { RefreshButton } from "./RefreshButton";

export const dynamic = "force-dynamic";

const nf = new Intl.NumberFormat("fr-FR");
const dayFmt = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", dateStyle: "short" });
const atFmt = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", dateStyle: "short", timeStyle: "short" });
const ok = <T,>(r: PromiseSettledResult<T>) => (r.status === "fulfilled" ? r.value : undefined);

// Change vs the previous period of the same length.
const delta = (cur: number, prev: number) => (prev ? `${cur >= prev ? "+" : "−"}${Math.abs(Math.round(((cur - prev) / prev) * 100))} % vs période précédente` : undefined);
const mmss = (s: number) => `${Math.floor(s / 60)} min ${String(Math.round(s % 60)).padStart(2, "0")} s`;

function Stat({ label, value, change }: { label: string; value?: string; change?: string }) {
  const down = change?.startsWith("−");
  return (
    <div className="bg-surface p-4">
      <p className="disp m-0 text-[26px] font-semibold leading-none">{value ?? "–"}</p>
      <p className="mt-1.5 text-xs text-muted">{label}</p>
      {value && change && <p className={`mt-1 text-xs ${down ? "text-amber" : "text-green"}`}>{change}</p>}
    </div>
  );
}

function Stats({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-3">{children}</div>;
}

function StaleNote({ c }: { c?: { at: number; stale: boolean } }) {
  return c?.stale ? <p className="m-0 text-xs text-amber">Données du {atFmt.format(new Date(c.at))}, la source n&apos;a pas répondu depuis.</p> : null;
}

// Horizontal bars: the share of the top value, count on the right.
function List({ title, rows }: { title: string; rows?: { key: string; value: number }[] }) {
  const max = Math.max(1, ...(rows ?? []).map((r) => r.value));
  return (
    <div className="min-w-0">
      <h3 className="h2 mb-2">{title}</h3>
      {rows ? (
        <ol className="m-0 flex list-none flex-col gap-1.5 p-0 text-sm">
          {rows.map((r) => (
            <li key={r.key} className="relative flex justify-between gap-3 overflow-hidden rounded px-2 py-1">
              <span aria-hidden="true" className="absolute inset-y-0 left-0 bg-[#10294A]" style={{ width: `${(r.value / max) * 100}%` }} />
              <span className="relative truncate">{r.key}</span><span className="relative text-muted">{nf.format(r.value)}</span>
            </li>
          ))}
        </ol>
      ) : <p className="text-sm text-muted">indisponible</p>}
    </div>
  );
}

function Table({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-line">
      <table className="w-full border-collapse text-sm">
        <thead><tr className="text-left text-xs text-muted">{head.map((h, i) => <th key={h} className={`px-3 py-2 font-normal ${i ? "text-right" : ""}`}>{h}</th>)}</tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={String(r[0])} className="border-t border-[#10294A]">
              {r.map((c, i) => <td key={head[i]} className={`px-3 py-2 ${i ? "text-right text-muted" : "max-w-[320px] truncate"}`}>{typeof c === "number" ? nf.format(c) : c}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default async function AudiencePage({ searchParams }: { searchParams: Promise<{ period?: string }> }) {
  const period = parsePeriod((await searchParams).period);
  const [gaR, gscR, endedR] = await Promise.allSettled([
    withTimeout(getGaSummary(period)), withTimeout(getGscSummary(period)), withTimeout(endedPagesWithImpressions(period)),
  ]);
  const gaC = ok(gaR), gscC = ok(gscR), ended = ok(endedR);
  const ga = gaC?.value, gsc = gscC?.value;

  return (
    <section aria-labelledby="aud-h" className="flex max-w-[1180px] flex-col gap-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 id="aud-h" className="h1 m-0">Audience</h1>
          <p className="mt-1.5 text-muted">Visites (Google Analytics) et recherche Google (Search Console).</p>
        </div>
        <nav aria-label="Période" className="flex overflow-hidden rounded-lg border border-line-strong">
          {([7, 28, 90] as const).map((p) => (
            <Link key={p} href={`/audience?period=${p}`} aria-current={p === period ? "page" : undefined}
              className={`flex min-h-10 items-center px-3.5 text-sm ${p === period ? "bg-[#163459] text-ink" : "text-muted hover:text-ink"}`}>{p} jours</Link>
          ))}
        </nav>
      </header>

      <section aria-labelledby="ga-h" className="flex flex-col gap-4">
        <h2 id="ga-h" className="flex flex-wrap items-center gap-3 text-lg font-semibold">Visites <RefreshButton source="ga" period={period} /></h2>
        <StaleNote c={gaC} />
        {!ga && <p className="m-0 text-alert">Google Analytics ne répond pas. Vérifiez le compte de service dans les variables d&apos;environnement.</p>}
        <Stats>
          <Stat label="visiteurs" value={ga && nf.format(ga.users)} change={ga && delta(ga.users, ga.prev.users)} />
          <Stat label="sessions" value={ga && nf.format(ga.sessions)} change={ga && delta(ga.sessions, ga.prev.sessions)} />
          <Stat label="pages vues" value={ga && nf.format(ga.views)} change={ga && delta(ga.views, ga.prev.views)} />
          <Stat label="nouveaux visiteurs" value={ga && nf.format(ga.newUsers)} />
          <Stat label="visiteurs qui reviennent" value={ga && nf.format(Math.max(0, ga.users - ga.newUsers))} />
          <Stat label="engagement moyen" value={ga && mmss(ga.engagementSec)} />
        </Stats>
        {ga && (
          <figure className="m-0 rounded-xl border border-line bg-[#04101F] p-4">
            <figcaption className="mb-2 text-sm text-fg">Visiteurs par jour</figcaption>
            <LineChart label="Visiteurs par jour" points={ga.days.map((d) => ({ label: d.date, value: d.users }))} />
          </figure>
        )}
        {ga && (
          <div className="grid gap-6 md:grid-cols-3">
            <List title="D'où ils viennent" rows={ga.sources.map((s) => ({ key: s.key, value: s.sessions }))} />
            <List title="Appareils" rows={ga.devices.map((s) => ({ key: s.key, value: s.sessions }))} />
            <List title="Pages les plus vues" rows={ga.pages.map((s) => ({ key: s.key, value: s.views }))} />
          </div>
        )}
      </section>

      <section aria-labelledby="gsc-h" className="flex flex-col gap-4">
        <h2 id="gsc-h" className="flex flex-wrap items-center gap-3 text-lg font-semibold">Recherche Google <RefreshButton source="gsc" period={period} /></h2>
        <StaleNote c={gscC} />
        <p className="m-0 text-xs text-muted">Search Console a environ 2 jours de retard.</p>
        <Stats>
          <Stat label="clics" value={gsc && nf.format(gsc.clicks)} change={gsc && delta(gsc.clicks, gsc.prev.clicks)} />
          <Stat label="impressions" value={gsc && nf.format(gsc.impressions)} change={gsc && delta(gsc.impressions, gsc.prev.impressions)} />
          <Stat label="taux de clic" value={gsc && `${(gsc.ctr * 100).toFixed(1).replace(".", ",")} %`} />
          <Stat label="position moyenne" value={gsc && gsc.position.toFixed(1).replace(".", ",")} />
        </Stats>
        {gsc && (
          <figure className="m-0 rounded-xl border border-line bg-[#04101F] p-4">
            <figcaption className="mb-2 text-sm text-fg">Clics par jour</figcaption>
            <LineChart label="Clics par jour" points={gsc.days.map((d) => ({ label: d.date, value: d.clicks }))} />
          </figure>
        )}
        <div className="grid gap-6 md:grid-cols-2">
          <List title="Ce qu'ils cherchent" rows={gsc?.queries.map((q) => ({ key: q.key, value: q.clicks }))} />
          <div className="min-w-0">
            <h3 className="h2 mb-2">Pages les plus vues sur Google</h3>
            {gsc ? <Table head={["Page", "Impressions", "Clics"]} rows={gsc.pages.slice(0, 10).map((p) => [p.key, p.impressions, p.clicks])} /> : <p className="text-sm text-muted">indisponible</p>}
          </div>
        </div>
        <div>
          <h3 className="h2 mb-1">Événements terminés encore montrés par Google</h3>
          <p className="mb-2 mt-0 text-xs text-muted">Ces pages déçoivent les visiteurs qui arrivent après la date.</p>
          {ended ? (
            ended.length
              ? <Table head={["Événement", "Fin", "Impressions", "Clics"]} rows={ended.map((e) => [e.title, e.end_date ? dayFmt.format(new Date(e.end_date)) : "–", e.impressions, e.clicks])} />
              : <p className="text-sm text-muted">Aucun. Google ne montre plus d&apos;événement terminé.</p>
          ) : <p className="text-sm text-muted">indisponible</p>}
        </div>
      </section>
    </section>
  );
}
