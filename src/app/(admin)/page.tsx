import Link from "next/link";
import { BarStrip } from "@/components/charts/BarStrip";
import { runAllChecks, withTimeout, type CheckResult } from "@/lib/checks";
import { gaDay } from "@/lib/ga";
import { alertStates, openInboxCount, recentRuns, type JobRun } from "@/lib/ops";

// Never prerender at build: the checks hit live sources.
export const dynamic = "force-dynamic";

const LIGHT = { green: "#16A34A", red: "var(--red)", unknown: "var(--muted)" } as const;
const DETAILS: Record<string, string> = { freshness: "/catalog", dataQuality: "/catalog", sitemap: "/catalog" };
const ok = <T,>(r: PromiseSettledResult<T>) => (r.status === "fulfilled" ? r.value : undefined);
const sinceFmt = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", dateStyle: "short", timeStyle: "short" });

function Card({ r, since }: { r: CheckResult; since?: Date }) {
  const href = DETAILS[r.key] ?? "/settings";
  return (
    <Link href={href} className="block rounded-lg border border-line bg-card p-4 hover:border-blue">
      <p className="flex items-center gap-2 text-sm font-medium">
        <span aria-hidden="true" className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: LIGHT[r.status] }} />
        {r.label}
        <span className="sr-only">{r.status === "green" ? "OK" : r.status === "red" ? "en alerte" : "inconnu"}</span>
      </p>
      <p className="disp mt-2 text-xl font-semibold">{r.value}</p>
      {r.detail && <p className="mt-1 text-xs text-muted">{r.detail}</p>}
      {since && <p className="mt-1 text-xs text-muted">depuis le {sinceFmt.format(new Date(since))}</p>}
    </Link>
  );
}

function Runs({ runs, job, metric, title }: { runs?: JobRun[]; job: JobRun["job"]; metric: string; title: string }) {
  const mine = runs?.filter((r) => r.job === job);
  return (
    <div>
      <p className="mb-1 text-sm font-medium">{title}</p>
      {mine ? (
        <BarStrip
          title={`${title} : 7 derniers runs`}
          bars={mine.map((r) => ({ value: Number(r.counts?.[metric] ?? 0), label: sinceFmt.format(new Date(r.started_at)), bad: r.status === "FAILED" }))}
        />
      ) : <p className="text-sm text-muted">indisponible</p>}
    </div>
  );
}

export default async function OverviewPage() {
  const [checks, today, runs, inbox, states] = await Promise.allSettled([
    runAllChecks(), withTimeout(gaDay("today")), withTimeout(recentRuns()), withTimeout(openInboxCount()), withTimeout(alertStates()),
  ]);
  const results = ok(checks) ?? [];
  const stateOf = new Map((ok(states) ?? []).map((s) => [s.check_key, s]));
  const ga = ok(today);
  const inboxCount = ok(inbox);

  return (
    <section className="space-y-8">
      <div>
        <p className="eyebrow mb-2">Vue d&apos;ensemble</p>
        <h1 className="text-2xl font-semibold">Tout va bien ?</h1>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {results.map((r) => {
          const s = stateOf.get(r.key);
          return <Card key={r.key} r={r} since={s?.status === r.status ? s.since : undefined} />;
        })}
      </div>
      <p className="text-sm">
        <span className="font-medium">Aujourd&apos;hui : </span>
        {ga ? `${ga.users} visiteurs · ${ga.views} vues · ${ga.topSource ?? "aucune source"}` : "Audience indisponible"}
      </p>
      <div className="flex flex-wrap items-end gap-10">
        <Runs runs={ok(runs)} job="INGESTION" metric="published" title="Imports" />
        <Runs runs={ok(runs)} job="ENRICHMENT" metric="enriched" title="Enrichissement" />
        <Link href="/inbox" className="text-sm hover:underline">
          Boîte de réception : {inboxCount === undefined ? "indisponible" : `${inboxCount} ouverts`}
        </Link>
      </div>
    </section>
  );
}
