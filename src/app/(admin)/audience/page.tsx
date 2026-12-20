import Link from "next/link";
import { redirect } from "next/navigation";
import { LineChart } from "@/components/charts/LineChart";
import { parsePeriod } from "@/lib/audience-cache";
import { withTimeout } from "@/lib/checks";
import { getGaSummary } from "@/lib/ga";
import { isAuthenticated } from "@/lib/guard";
import { endedPagesWithImpressions, getGscSummary } from "@/lib/gsc";
import { RefreshButton } from "./RefreshButton";

export const dynamic = "force-dynamic";

const nf = new Intl.NumberFormat("fr-FR");
const dayFmt = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", dateStyle: "short" });
const ok = <T,>(r: PromiseSettledResult<T>) => (r.status === "fulfilled" ? r.value : undefined);

function Stat({ label, value }: { label: string; value?: string }) {
  return (
    <div className="rounded-lg border border-line bg-card p-4">
      <p className="text-sm font-medium">{label}</p>
      <p className="disp mt-2 text-xl font-semibold">{value ?? "indisponible"}</p>
    </div>
  );
}

function List({ title, rows }: { title: string; rows?: { key: string; value: number }[] }) {
  return (
    <div>
      <p className="mb-1 text-sm font-medium">{title}</p>
      {rows ? (
        <ol className="space-y-1 text-sm">
          {rows.map((r) => <li key={r.key} className="flex justify-between gap-3"><span className="truncate">{r.key}</span><span>{nf.format(r.value)}</span></li>)}
        </ol>
      ) : <p className="text-sm text-muted">indisponible</p>}
    </div>
  );
}

export default async function AudiencePage({ searchParams }: { searchParams: Promise<{ period?: string }> }) {
  if (!(await isAuthenticated())) redirect("/login");
  const period = parsePeriod((await searchParams).period);
  const [gaR, gscR, endedR] = await Promise.allSettled([
    withTimeout(getGaSummary(period)), withTimeout(getGscSummary(period)), withTimeout(endedPagesWithImpressions(period)),
  ]);
  const ga = ok(gaR), gsc = ok(gscR), ended = ok(endedR);

  return (
    <section className="space-y-8">
      <div>
        <p className="eyebrow mb-2">Audience</p>
        <h1 className="text-2xl font-semibold">Visites et recherche Google</h1>
        <nav className="mt-3 flex gap-3 text-sm" aria-label="Période">
          {([7, 28, 90] as const).map((p) => (
            <Link key={p} href={`/audience?period=${p}`} className={p === period ? "font-semibold underline" : "text-muted"}>{p} jours</Link>
          ))}
        </nav>
      </div>

      <div className="space-y-4">
        <h2 className="flex items-center gap-3 text-lg font-semibold">Google Analytics <RefreshButton source="ga" /></h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <Stat label="Visiteurs" value={ga && nf.format(ga.users)} />
          <Stat label="Sessions" value={ga && nf.format(ga.sessions)} />
          <Stat label="Pages vues" value={ga && nf.format(ga.views)} />
        </div>
        {ga && <LineChart label="Visiteurs par jour" points={ga.days.map((d) => ({ label: d.date, value: d.users }))} />}
        <div className="grid gap-6 sm:grid-cols-2">
          <List title="Sources" rows={ga?.sources.map((s) => ({ key: s.key, value: s.sessions }))} />
          <List title="Pages les plus vues" rows={ga?.pages.map((s) => ({ key: s.key, value: s.views }))} />
        </div>
      </div>

      <div className="space-y-4">
        <h2 className="flex items-center gap-3 text-lg font-semibold">Search Console <RefreshButton source="gsc" /></h2>
        <p className="text-xs text-muted">Les données Search Console ont environ 2 jours de retard.</p>
        <div className="grid gap-4 sm:grid-cols-3">
          <Stat label="Clics" value={gsc && nf.format(gsc.clicks)} />
          <Stat label="Impressions" value={gsc && nf.format(gsc.impressions)} />
          <Stat label="Position moyenne" value={gsc && gsc.position.toFixed(1)} />
        </div>
        {gsc && <LineChart label="Clics par jour" points={gsc.days.map((d) => ({ label: d.date, value: d.clicks }))} />}
        <List title="Requêtes principales" rows={gsc?.queries.map((q) => ({ key: q.key, value: q.clicks }))} />
        <div>
          <p className="mb-1 text-sm font-medium">Événements terminés encore vus sur Google</p>
          {ended ? (
            ended.length ? (
              <table className="w-full text-sm">
                <thead><tr className="text-left text-muted"><th>Événement</th><th>Fin</th><th>Impressions</th><th>Clics</th></tr></thead>
                <tbody>
                  {ended.map((e) => (
                    <tr key={e.slug}><td>{e.title}</td><td>{e.end_date ? dayFmt.format(new Date(e.end_date)) : "—"}</td><td>{nf.format(e.impressions)}</td><td>{nf.format(e.clicks)}</td></tr>
                  ))}
                </tbody>
              </table>
            ) : <p className="text-sm text-muted">Aucun.</p>
          ) : <p className="text-sm text-muted">indisponible</p>}
        </div>
      </div>
    </section>
  );
}
