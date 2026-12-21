import Link from "next/link";
import { recentActivity, type Activity } from "@/lib/activity";
import { countTabs } from "@/lib/catalog-db";
import { slots } from "@/lib/check-history";
import { runAllChecks, withTimeout } from "@/lib/checks";
import { gaDay } from "@/lib/ga";
import { alertStates, openInboxCount, recentRuns, type JobRun } from "@/lib/ops";
import { CheckList } from "./CheckList";

// Never prerender at build: the checks hit live sources.
export const dynamic = "force-dynamic";

const ok = <T,>(r: PromiseSettledResult<T>) => (r.status === "fulfilled" ? r.value : undefined);
const tz = { timeZone: "Europe/Paris" } as const;
const dayFmt = new Intl.DateTimeFormat("fr-FR", { ...tz, weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
const timeFmt = new Intl.DateTimeFormat("fr-FR", { ...tz, hour: "2-digit", minute: "2-digit" });
const shortFmt = new Intl.DateTimeFormat("fr-FR", { ...tz, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const nf = new Intl.NumberFormat("fr-FR");
const SLOT_COLOR = { green: "var(--green)", red: "var(--red)", unknown: "#3B5677", none: "#10294A" } as const;
const TONE = { good: "var(--green)", bad: "var(--red)", info: "var(--blue)", you: "var(--muted)" } as const;

function headline(green: number, total: number): string {
  if (!total) return "Contrôles indisponibles.";
  if (green === total) return "Tout tourne normalement.";
  return green === 1 ? `1 système sur ${total} tourne normalement.` : `${green} systèmes sur ${total} tournent normalement.`;
}

function FilmStrip() {
  const list = slots();
  const red = list.filter((s) => s.status === "red").length, recorded = list.filter((s) => s.status !== "none").length;
  return (
    <figure className="m-0 rounded-xl border border-line bg-[#04101F] px-5 pb-3.5 pt-4">
      <figcaption className="mb-3 flex flex-wrap justify-between gap-3 text-xs text-muted">
        <span className="font-medium text-fg">Les dernières 24 heures, contrôle par contrôle</span>
        <span className="flex flex-wrap gap-3.5">
          {([["green", "tout au vert"], ["red", "au moins une alerte"], ["unknown", "source muette"]] as const).map(([k, l]) => (
            <span key={k}><span aria-hidden="true" className="mr-1.5 inline-block h-2 w-2 rounded-sm" style={{ background: SLOT_COLOR[k] }} />{l}</span>
          ))}
        </span>
      </figcaption>
      <div role="img" aria-label={`${recorded} contrôles enregistrés sur 24 h, dont ${red} avec au moins une alerte`} className="flex h-[72px] items-end gap-px sm:gap-0.5">
        {list.map((s, i) => (
          <span key={s.at} title={`${timeFmt.format(new Date(s.at))}${s.red.length ? ` : ${s.red.join(", ")}` : ""}`} className="bar flex-1 rounded-sm"
            style={{ height: s.status === "red" ? 72 : s.status === "green" ? 36 + ((i * 7) % 11) : s.status === "unknown" ? 20 : 6, background: SLOT_COLOR[s.status], animationDelay: `${i * 6}ms` }} />
        ))}
      </div>
      <div className="mt-2 flex justify-between text-xs text-muted"><span>il y a 24 h</span><span className="hidden sm:inline">il y a 12 h</span><span>maintenant</span></div>
      {recorded < 4 && <p className="mt-2 text-xs text-muted">L&apos;historique se remplit à chaque contrôle (toutes les 15 min) et repart de zéro au redémarrage de l&apos;app.</p>}
    </figure>
  );
}

function Runs({ runs, job, metric, title }: { runs?: JobRun[]; job: JobRun["job"]; metric: string; title: string }) {
  const mine = runs?.filter((r) => r.job === job);
  if (!mine?.length) return <div><p className="mb-1.5 text-[13px]">{title}</p><p className="text-sm text-muted">indisponible</p></div>;
  const vals = mine.map((r) => Number(r.counts?.[metric] ?? 0)), max = Math.max(1, ...vals);
  const last = mine[mine.length - 1];
  return (
    <div>
      <p className="mb-1.5 flex justify-between text-[13px]"><span>{title}</span><span className="text-muted">{last.status === "FAILED" ? "échec" : `${nf.format(vals[vals.length - 1])}`}, {shortFmt.format(new Date(last.started_at))}</span></p>
      <div role="img" aria-label={`${title} : ${mine.length} derniers passages, ${mine.filter((r) => r.status === "FAILED").length} en échec`} className="flex h-10 items-end gap-1">
        {mine.map((r, i) => (
          <span key={String(r.started_at)} title={`${shortFmt.format(new Date(r.started_at))} : ${r.status === "FAILED" ? "échec" : vals[i]}`} className="flex-1 rounded-[3px]"
            style={{ height: Math.max(6, Math.round((vals[i] / max) * 40)), background: r.status === "FAILED" ? "var(--red)" : "var(--blue)" }} />
        ))}
      </div>
    </div>
  );
}

function Journal({ items }: { items?: Activity[] }) {
  if (!items) return <p className="text-sm text-muted">Journal indisponible.</p>;
  if (!items.length) return <p className="text-sm text-muted">Rien pour l&apos;instant.</p>;
  return (
    <ol className="m-0 list-none p-0">
      {items.map((a) => (
        <li key={`${String(a.at)}|${a.text}`} className="flex gap-3 border-b border-[#10294A] py-2">
          <span className="w-[86px] shrink-0 pt-px text-xs text-muted">{shortFmt.format(new Date(a.at))}</span>
          <span aria-hidden="true" className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: TONE[a.tone] }} />
          <span className="min-w-0 text-[#C9D2DE]">{a.text}</span>
        </li>
      ))}
    </ol>
  );
}

export default async function OverviewPage() {
  const [checksR, todayR, runsR, inboxR, statesR, activityR, countsR] = await Promise.allSettled([
    runAllChecks(), withTimeout(gaDay("today")), withTimeout(recentRuns()), withTimeout(openInboxCount()),
    withTimeout(alertStates()), withTimeout(recentActivity()), withTimeout(countTabs()),
  ]);
  const results = ok(checksR) ?? [];
  const stateOf = new Map((ok(statesR) ?? []).map((s) => [s.check_key, s]));
  const ga = ok(todayR), inbox = ok(inboxR), problems = ok(countsR)?.problems;
  const reds = results.filter((r) => r.status === "red");
  const rows = results.map((r) => {
    const s = stateOf.get(r.key);
    return {
      key: r.key, label: r.label, rule: r.rule, status: r.status, value: r.value, detail: r.detail,
      since: s?.status === r.status && s.since ? new Date(s.since).toISOString() : undefined,
      mutedUntil: s?.muted_until ? new Date(s.muted_until).toISOString() : undefined,
    };
  });

  return (
    <section aria-labelledby="ov-h" className="flex max-w-[1180px] flex-col gap-7">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="mb-1.5 text-muted">{dayFmt.format(new Date())}</p>
          <h1 id="ov-h" className="m-0 max-w-[18ch] text-[clamp(32px,4.4vw,56px)] font-semibold leading-[1.02] tracking-[-0.035em]">
            {headline(results.filter((r) => r.status === "green").length, results.length)}
          </h1>
          {reds.map((r) => (
            <p key={r.key} className="mt-3 flex items-start gap-2 text-base text-alert">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true" className="mt-1 shrink-0"><path d="M12 3 2 20h20L12 3Z" /><path d="M12 10v4M12 17h.01" /></svg>
              {r.label} : {r.value}{r.detail ? ` (${r.detail})` : ""}.
            </p>
          ))}
        </div>
        {problems ? <Link href="/catalog?tab=problems" className="btn btn-primary">Corriger {nf.format(problems)} événements</Link> : null}
      </header>

      <FilmStrip />

      <div className="flex flex-wrap items-start gap-6">
        <section aria-labelledby="chk-h" className="min-w-0 flex-[3_1_440px]">
          <h2 id="chk-h" className="h2 mb-2.5">Contrôles <span className="font-sans text-xs font-normal text-muted">touchez une ligne pour sa règle et ses réglages</span></h2>
          {results.length ? <CheckList checks={rows} /> : <p className="text-sm text-muted">Contrôles indisponibles.</p>}
        </section>

        <div className="flex min-w-0 flex-[2_1_300px] flex-col gap-6">
          <section aria-labelledby="today-h">
            <h2 id="today-h" className="h2 mb-2.5">Aujourd&apos;hui</h2>
            <div className="grid grid-cols-3 gap-px overflow-hidden rounded-xl border border-line bg-line">
              <div className="bg-surface p-3.5"><p className="disp m-0 text-[26px] font-semibold leading-none">{ga ? nf.format(ga.users) : "–"}</p><p className="mt-1.5 text-xs text-muted">visiteurs</p></div>
              <div className="bg-surface p-3.5"><p className="disp m-0 text-[26px] font-semibold leading-none">{ga ? nf.format(ga.views) : "–"}</p><p className="mt-1.5 text-xs text-muted">pages vues</p></div>
              <Link href="/inbox" className="bg-surface p-3.5"><span className="disp block text-[26px] font-semibold leading-none text-ink">{inbox ?? "–"}</span><span className="mt-1.5 block text-xs text-[#8FB8F5]">messages ouverts</span></Link>
            </div>
            <p className="mt-2 text-xs text-muted">{ga ? `Source principale : ${ga.topSource ?? "aucune"}` : "Audience indisponible"}</p>
          </section>
          <section aria-labelledby="runs-h" className="flex flex-col gap-3.5">
            <h2 id="runs-h" className="h2 m-0">Les 7 derniers passages</h2>
            <Runs runs={ok(runsR)} job="INGESTION" metric="published" title="Imports" />
            <Runs runs={ok(runsR)} job="ENRICHMENT" metric="enriched" title="Enrichissement" />
          </section>
          <section aria-labelledby="act-h">
            <h2 id="act-h" className="h2 mb-1.5">Journal</h2>
            <Journal items={ok(activityR)} />
            <Link href="/settings?tab=journal" className="mt-2 inline-block py-1.5 text-[#8FB8F5]">Tout le journal d&apos;audit</Link>
          </section>
        </div>
      </div>
    </section>
  );
}
