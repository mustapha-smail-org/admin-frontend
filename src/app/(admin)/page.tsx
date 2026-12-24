import Link from "next/link";
import { EventPhoto } from "@/components/EventPhoto";
import { Icon, type IconName } from "@/components/Icon";
import { LevelMark, Section } from "@/components/ui";
import { recentActivity, type Activity } from "@/lib/activity";
import { countTabs } from "@/lib/catalog-db";
import { checkDef, DEFAULT_CHECKS, LEVEL_NAME, type Judged } from "@/lib/check-defs";
import { latestTick, slots, type Slot } from "@/lib/check-history";
import { judgeAll, runAllChecks, withTimeout } from "@/lib/checks";
import { gaDay, getGaSummary } from "@/lib/ga";
import { getGscSummary } from "@/lib/gsc";
import { homePreview, type HomeEvent } from "@/lib/homepage";
import { alertStates, catalogHealth, openInboxCount, openReportCount } from "@/lib/ops";
import { addDays, paris, published, shortDay } from "@/lib/range";
import { loadAdminSettings } from "@/lib/settings-db";
import { REASON_TEXT, reasonOf } from "@/lib/source-error";
import { CheckRows } from "./CheckRows";
import { MuteMenu } from "./MuteMenu";

// Never prerender at build: the checks hit live sources.
export const dynamic = "force-dynamic";

const ok = <T,>(r: PromiseSettledResult<T>) => (r.status === "fulfilled" ? r.value : undefined);
const tz = { timeZone: "Europe/Paris" } as const;
const dayFmt = new Intl.DateTimeFormat("fr-FR", { ...tz, weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
const timeFmt = new Intl.DateTimeFormat("fr-FR", { ...tz, hour: "2-digit", minute: "2-digit" });
const shortFmt = new Intl.DateTimeFormat("fr-FR", { ...tz, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const nf = new Intl.NumberFormat("fr-FR");
const many = (n: number, one: string, more = `${one}s`) => `${nf.format(n)} ${n > 1 ? more : one}`;

type Todo = { key: string; level: "crit" | "warn"; title: string; text: string; href: string; action: string; check?: boolean };
const GO: Record<string, string> = {
  "/connections": "Voir la connexion", "/alerts?check=server": "Régler l’alerte", "/alerts?check=publicApi": "Voir les erreurs", "/catalog": "Voir le catalogue", "/catalog?tab=problems": "Corriger les fiches",
  "/catalog?tab=unenriched": "Voir les non enrichis", "/settings": "Changer le budget",
};
function todoOf(r: Judged): Todo {
  const href = checkDef(r.key)?.href ?? "/alerts";
  return { key: r.key, level: r.level as Todo["level"], title: r.label, text: r.bad.join(", ") + (r.detail ? ` (${r.detail})` : ""), href, action: GO[href] ?? "Voir", check: true };
}

function headline(todo: number, unknown: number): string {
  if (todo) return `${many(todo, "chose")} à traiter${unknown ? "." : ", le reste tourne."}`;
  return unknown ? `${many(unknown, "contrôle")} sans réponse.` : "Tout tourne. Rien à traiter.";
}

function TodoList({ items }: { items: Todo[] }) {
  if (!items.length) return null;
  return (
    <div className="flex flex-col gap-2">
      <ul className="list">
        {items.slice(0, 3).map((t) => (
          <li key={t.key} className="item flex-wrap">
            <div className="flex-[1_1_190px]"><LevelMark level={t.level}>{t.title}</LevelMark><p className="text-[13px] text-muted">{t.text}</p></div>
            <div className="flex gap-2"><Link href={t.href} className="btn">{t.action}</Link>{t.check && <MuteMenu checkKey={t.key} label={t.title} />}</div>
          </li>
        ))}
      </ul>
      {items.length > 3 && (
        <p className="flex flex-wrap gap-x-3 gap-y-1 text-[13px] text-muted">Aussi :
          {items.slice(3).map((t) => <Link key={t.key} href={t.href} className="text-sky hover:underline">{t.title}</Link>)}
        </p>
      )}
    </div>
  );
}

function OnShow({ hero }: { hero?: HomeEvent }) {
  return (
    <section className="flex flex-col gap-2" aria-labelledby="show-h">
      <div className="flex min-h-9 items-center justify-between gap-2">
        <h2 id="show-h">À l’affiche sur le site</h2>
        <Link href="/catalog?tab=home" className="btn btn-icon btn-quiet" aria-label="Voir tout l’accueil du site" data-tip="Voir tout l’accueil du site"><Icon name="grid" /></Link>
      </div>
      {hero ? (
        <Link href={`/catalog?tab=home&event=${encodeURIComponent(hero.id)}`} className="photo aspect-[16/10]">
          <EventPhoto src={hero.image} />
          <span className="caption">
            <strong className="disp line-clamp-2 text-xl leading-tight tracking-tight">{hero.title}</strong>
            <span className="text-[13px]">{[hero.venue, hero.startAt && shortFmt.format(new Date(hero.startAt))].filter(Boolean).join(", ")}</span>
          </span>
        </Link>
      ) : <div className="empty flex-1"><p className="text-muted">Le site n’a pas répondu, ou son accueil est vide.</p></div>}
    </section>
  );
}

function Strip({ list }: { list: Slot[] }) {
  const recorded = list.filter((s) => s.level !== "none").length, crit = list.filter((s) => s.level === "crit").length;
  const text = crit ? `${many(crit, "passage critique", "passages critiques")} sur ${recorded}, avec vos seuils actuels` : "Aucun passage critique avec vos seuils actuels";
  return (
    <Section id="strip" title="24 dernières heures">
      <p className="text-[13px] text-muted">{recorded < 4 ? "L’historique se remplit toutes les 15 min et repart de zéro à chaque mise à jour de la régie." : text}</p>
      <div className="bars" role="img" aria-label={text}>
        {list.map((s) => (
          <i key={s.at} data-level={s.level} data-tip={`${timeFmt.format(s.at)}, ${s.level === "none" ? "pas de contrôle" : LEVEL_NAME[s.level].toLowerCase()}${s.bad.length ? ` : ${s.bad.join(", ")}` : ""}`} />
        ))}
      </div>
      <div className="flex justify-between text-[13px] text-muted"><span>il y a 24 h</span><span>maintenant</span></div>
    </Section>
  );
}

function Spark({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const min = Math.min(...values), span = Math.max(...values) - min || 1;
  const points = values.map((v, i) => `${(i / (values.length - 1)) * 100},${22 - ((v - min) / span) * 20}`).join(" ");
  return <svg viewBox="0 0 100 24" preserveAspectRatio="none" className="mt-2.5 block h-6 w-full" aria-hidden="true"><polyline points={points} fill="none" stroke="var(--sky)" strokeWidth="1.6" vectorEffect="non-scaling-stroke" /></svg>;
}

function Kpi({ href, value, label, note, series }: { href: string; value?: number; label: string; note?: string; series?: number[] }) {
  return (
    <Link href={href} className="kpi">
      <b>{value === undefined ? "–" : nf.format(value)}</b><span className="text-[13px] text-muted">{label}</span>
      {series ? <Spark values={series} /> : note && <span className="mt-2.5 block text-[13px] text-muted">{note}</span>}
    </Link>
  );
}

const TONE: Record<Activity["tone"], [IconName, string]> = { good: ["check", "text-ok"], bad: ["crit", "text-crit"], info: ["list", "text-muted"], you: ["cog", "text-muted"] };
function ActivityList({ items }: { items?: Activity[] }) {
  if (!items?.length) return <p className="text-muted">{items ? "Rien pour l’instant." : "Le journal ne répond pas."}</p>;
  return (
    <ul>
      {items.map((a) => (
        <li key={`${String(a.at)}|${a.text}`} className="flex gap-3 py-2">
          <Icon name={TONE[a.tone][0]} className={`mt-0.5 ${TONE[a.tone][1]}`} />
          <span className="flex-1">{a.text}<br /><span className="text-[13px] text-muted">{shortFmt.format(new Date(a.at))}</span></span>
        </li>
      ))}
    </ul>
  );
}

export default async function OverviewPage() {
  const today = paris().date, week = { from: addDays(today, -6), to: today }, clicksWeek = published({ from: addDays(today, -8), to: today }, today)!;
  const [readingsR, settingsR, statesR, inboxR, reportsR, healthR, countsR, activityR, gaR, gaWeekR, gscR, homeR] = await Promise.allSettled([
    latestTick()?.readings ?? runAllChecks(), withTimeout(loadAdminSettings()), withTimeout(alertStates()), withTimeout(openInboxCount()), withTimeout(openReportCount()),
    withTimeout(catalogHealth()), withTimeout(countTabs()), withTimeout(recentActivity(6)), withTimeout(gaDay("today")), withTimeout(getGaSummary(week)),
    withTimeout(getGscSummary(clicksWeek)), withTimeout(homePreview()),
  ]);
  const settings = ok(settingsR)?.checks ?? DEFAULT_CHECKS;
  const results = judgeAll(ok(readingsR) ?? {}, settings);
  const now = new Date();
  const muted = new Set((ok(statesR) ?? []).filter((s) => s.muted_until && new Date(s.muted_until) > now).map((s) => s.check_key));
  const gsc = ok(gscR)?.value, ga = ok(gaR), reports = ok(reportsR), problems = ok(countsR)?.problems;

  const todo: Todo[] = [
    ...["crit", "warn"].flatMap((level) => results.filter((r) => r.level === level && !muted.has(r.key)).map(todoOf)),
    ...(gscR.status === "rejected" ? [{ key: "gsc", level: "warn" as const, title: "Search Console", text: REASON_TEXT[reasonOf(gscR.reason)], href: "/connections?fix=gsc", action: "Voir la connexion" }] : []),
    ...(reports ? [{ key: "reports", level: "warn" as const, title: `${many(reports, "signalement")} à lire`, text: "Envoyés par des visiteurs du site", href: "/inbox", action: "Lire" }] : []),
  ];
  const databaseDown = [settingsR, statesR, inboxR].every((r) => r.status === "rejected");

  return (
    <div className="flex flex-col gap-10">
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <section className="flex flex-col gap-4">
          <p className="text-muted first-letter:uppercase">{dayFmt.format(now)}</p>
          <h1>{headline(todo.length, results.filter((r) => r.level === "unknown").length)}</h1>
          {databaseDown && (
            <div className="notice" role="status">
              <LevelMark level="warn">La base de données ne répond pas</LevelMark>
              <span className="flex-[1_1_180px] text-[13px] text-muted">Seuils par défaut utilisés. Les chiffres du catalogue et les messages manquent.</span>
            </div>
          )}
          <TodoList items={todo} />
        </section>
        <OnShow hero={ok(homeR)?.hero} />
      </div>

      <Strip list={slots(settings)} />

      <section className="kpis" aria-label="Chiffres du jour">
        <Kpi href="/audience?p=today" value={ga?.users} label="visiteurs aujourd’hui" note={ga ? undefined : "Google Analytics ne répond pas"} series={ok(gaWeekR)?.value.series.map((s) => s.value)} />
        <Kpi href="/catalog" value={ok(healthR)?.live_events} label="événements en ligne" note={problems === undefined ? undefined : `${nf.format(problems)} à corriger`} />
        <Kpi href={gsc ? "/audience?tab=gsc" : "/connections?fix=gsc"} value={gsc?.series.at(-1)?.value} label={`clics Google le ${shortDay(clicksWeek.to)}`} note="À reconnecter" series={gsc?.series.map((s) => s.value)} />
        <Kpi href="/inbox" value={ok(inboxR)} label="messages ouverts" note={reports === undefined ? undefined : `dont ${many(reports, "signalement")}`} />
      </section>

      <div className="grid gap-8 lg:grid-cols-2">
        <Section id="checks" title="Contrôles" action={<Link href="/alerts" className="btn btn-icon btn-quiet" aria-label="Régler les seuils" data-tip="Régler les seuils"><Icon name="cog" /></Link>}>
          <CheckRows rows={results.map((r) => ({ key: r.key, label: r.label, level: r.level, value: r.value, muted: muted.has(r.key) }))} />
        </Section>
        <Section id="activity" title="Activité" action={<Link href="/settings#journal" className="btn btn-icon btn-quiet" aria-label="Tout le journal" data-tip="Tout le journal"><Icon name="list" /></Link>}>
          <ActivityList items={ok(activityR)} />
        </Section>
      </div>
    </div>
  );
}
