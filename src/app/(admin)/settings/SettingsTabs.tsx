"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useToast } from "@/components/Toast";
import { latestFetcher } from "@/lib/latest";
import { MUTE_HOURS, validateConfig } from "@/lib/settings-validate";
import type { AlertRow, AuditRow, ConfigRow } from "@/lib/settings-validate";

// One instance of this screen at a time, so one fetcher: a newer request aborts the older one.
const load = latestFetcher();

type Ser<T> = { [K in keyof T]: T[K] extends Date | null ? string | null : T[K] };
const TABS = { config: "Configuration", alerts: "Alertes", journal: "Journal d'audit", session: "Session" } as const;
type TabKey = keyof typeof TABS;
const isTabKey = (v: unknown): v is TabKey => typeof v === "string" && v in TABS;
const LABEL: Record<string, string> = {
  "enrichment.batch-size": "Événements par passage", "enrichment.daily-budget": "Appels Gemini par jour",
  "enrichment.interval": "Délai entre deux passages", "enrichment.soft-paused": "Enrichissement",
};
const dateFmt = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", dateStyle: "short", timeStyle: "short" });
const when = (d: string | null) => (d ? dateFmt.format(new Date(d)) : "–");

async function post(url: string, body?: unknown): Promise<{ actor?: string; until?: string | null; ok?: boolean } | undefined> {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body ?? {}) }).catch(() => undefined);
  return res?.ok ? ((await res.json().catch(() => ({}))) as { actor?: string; until?: string | null; ok?: boolean }) : undefined;
}

function ConfigField({ row }: { row: Ser<ConfigRow> }) {
  const [value, setValue] = useState(row.value);
  const [saved, setSaved] = useState({ by: row.updated_by, at: row.updated_at });
  const toast = useToast();
  const error = validateConfig(row.key, row.type, value);
  const label = LABEL[row.key] ?? row.key;

  async function save() {
    if (error) return;
    const r = await post("/api/settings/config", { key: row.key, value });
    if (!r) return toast(`Échec : ${label} inchangé`);
    setSaved({ by: r.actor ?? null, at: new Date().toISOString() });
    toast(`${label} enregistré, pris en compte au prochain passage`);
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); void save(); }} className="flex flex-col gap-2 border-t border-[#10294A] p-4 first:border-t-0 md:grid md:grid-cols-[minmax(0,1fr)_220px_auto] md:items-start md:gap-4">
      <div className="min-w-0">
        <label htmlFor={`cfg-${row.key}`} className="font-medium text-ink">{label}</label>
        <p className="m-0 text-sm text-muted">{row.description}</p>
        {row.key === "enrichment.interval" && <p className="m-0 text-xs text-muted">Format ISO : PT5M = 5 min. À PT30M ou plus, le contrôle Enrichissement passe au rouge.</p>}
        <p className="m-0 mt-1 text-xs text-muted">Modifié par {saved.by ?? "–"}, {when(saved.at)} · <code>{row.key}</code></p>
      </div>
      <div>
        {row.type === "BOOL" ? (
          <select id={`cfg-${row.key}`} value={value} onChange={(e) => setValue(e.target.value)} className="fld w-full">
            <option value="false">{row.key === "enrichment.soft-paused" ? "Actif" : "Non"}</option>
            <option value="true">{row.key === "enrichment.soft-paused" ? "En pause" : "Oui"}</option>
          </select>
        ) : (
          <input id={`cfg-${row.key}`} value={value} onChange={(e) => setValue(e.target.value)} aria-invalid={!!error} aria-describedby={error ? `err-${row.key}` : undefined} className="fld w-full" />
        )}
        {error && <p id={`err-${row.key}`} role="alert" className="m-0 mt-1 text-sm text-alert">{error}</p>}
      </div>
      <button type="submit" disabled={!!error || value === row.value && saved.at === row.updated_at} className="btn self-start">Enregistrer</button>
    </form>
  );
}

function Alerts({ alerts, labels }: { alerts: Ser<AlertRow>[]; labels: Record<string, string> }) {
  const [rows, setRows] = useState(alerts.filter((a) => a.check_key in labels));
  const toast = useToast();

  async function mute(key: string, hours: number | null) {
    const r = await post("/api/settings/mute", { key, hours });
    if (!r) return toast("Échec : alerte inchangée");
    setRows((all) => all.map((x) => (x.check_key === key ? { ...x, muted_until: r.until ?? null } : x)));
    toast(r.until ? `${labels[key]} : coupée jusqu'au ${when(r.until)}` : `${labels[key]} : réactivée`);
  }

  return (
    <div className="flex flex-col gap-6">
      <p className="m-0 max-w-[70ch] text-muted">Un contrôle qui passe au rouge envoie un message Telegram, puis un rappel toutes les 24 h tant qu&apos;il reste rouge, et un message quand il revient au vert. Couper une alerte ne coupe pas le contrôle : il reste visible dans la vue d&apos;ensemble.</p>
      <ul className="m-0 list-none overflow-hidden rounded-xl border border-line p-0">
        {rows.map((a) => {
          const muted = a.muted_until && new Date(a.muted_until) > new Date();
          return (
            <li key={a.check_key} className="flex flex-wrap items-center gap-3 border-t border-[#10294A] px-4 py-3 first:border-t-0">
              <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-full ${a.status === "red" ? "bg-red" : a.status === "green" ? "bg-green" : "bg-[#3B5677]"}`} />
              <span className="min-w-0 flex-1">
                <span className="block text-ink">{labels[a.check_key]}</span>
                <span className={`block text-xs ${muted ? "text-amber" : "text-muted"}`}>{muted ? `Coupée jusqu'au ${when(a.muted_until)}` : `${a.status === "red" ? "Rouge" : a.status === "green" ? "Vert" : "Inconnu"} depuis ${when(a.since)}`}</span>
              </span>
              <span className="flex flex-wrap gap-1.5">
                {MUTE_HOURS.map((h) => (
                  <button key={h} onClick={() => void mute(a.check_key, h)} className="btn min-h-9 px-2.5 text-sm">Couper {h === 168 ? "7 j" : `${h} h`}</button>
                ))}
                {muted && <button onClick={() => void mute(a.check_key, null)} className="btn min-h-9 px-2.5 text-sm">Réactiver</button>}
              </span>
            </li>
          );
        })}
        {rows.length === 0 && <li className="px-4 py-3 text-muted">Aucun contrôle n&apos;a encore tourné. Le premier passe dans les 15 min après le démarrage.</li>}
      </ul>
      <section aria-labelledby="digest-h" className="flex flex-col gap-3">
        <h3 id="digest-h" className="h2 m-0">Résumé du matin</h3>
        <p className="m-0 text-sm text-muted">Envoyé chaque jour à 09:00 sur Telegram. Il ressemble à ceci :</p>
        <pre className="m-0 max-w-md whitespace-pre-wrap rounded-xl border border-line bg-[#04101F] p-4 font-sans text-sm text-fg">{"Paname Spot, résumé d'hier\nVisiteurs : 412\nImport : 3156 publiés\nEnrichissement : 120 enrichis\nBoîte de réception : 3 ouverts"}</pre>
        <button onClick={async () => toast((await post("/api/settings/test-alert"))?.ok ? "Alerte test envoyée sur Telegram" : "Envoi impossible : vérifiez le bot Telegram")}
          className="btn self-start">Envoyer une alerte test</button>
      </section>
    </div>
  );
}

type Page = { rows: Ser<AuditRow>[]; nextCursor?: string };

function Journal() {
  const [action, setAction] = useState("");
  const [actor, setActor] = useState("");
  const [applied, setApplied] = useState({ action: "", actor: "" });
  const [rows, setRows] = useState<Ser<AuditRow>[]>([]);
  const [next, setNext] = useState<string>();
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");

  async function fetchPage(f: { action: string; actor: string }, cursor?: string) {
    const q = new URLSearchParams({ ...(f.action && { action: f.action }), ...(f.actor && { actor: f.actor }), ...(cursor && { cursor }) });
    try {
      const page = await load<Page>(`/api/settings/journal?${q}`);
      if (!page) return;
      setRows((r) => (cursor ? [...r, ...page.rows] : page.rows));
      setNext(page.nextCursor);
      setState("ready");
    } catch {
      setState("error");
    }
  }

  useEffect(() => {
    // First page on mount only; fetchPage sets state after its await, never synchronously.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void fetchPage(applied);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={(e) => { e.preventDefault(); setState("loading"); const f = { action, actor }; setApplied(f); void fetchPage(f); }} className="flex flex-wrap gap-2">
        <input value={action} onChange={(e) => setAction(e.target.value)} placeholder="Action, ex. set_event_hidden" maxLength={64} aria-label="Action" className="fld" />
        <input value={actor} onChange={(e) => setActor(e.target.value)} placeholder="Qui, ex. checker" maxLength={64} aria-label="Acteur" className="fld" />
        <button type="submit" className="btn">Filtrer</button>
      </form>
      {state === "error" && <p role="alert" className="text-alert">Chargement impossible. Vérifiez le contrôle « Base de données ».</p>}
      {state === "loading" && <p className="text-muted">Chargement…</p>}
      {state === "ready" && rows.length === 0 && <p className="text-muted">Aucune entrée pour ce filtre.</p>}
      <ul className="m-0 list-none overflow-hidden rounded-xl border border-line p-0 empty:hidden">
        {rows.map((r) => (
          <li key={r.id} className="border-t border-[#10294A] px-4 py-2.5 text-sm first:border-t-0">
            <span className="text-muted">{when(r.at)}</span> <span className="text-ink">{r.actor}</span> {r.action} {r.target}
            <code className="block truncate text-xs text-muted">{JSON.stringify(r.details)}</code>
          </li>
        ))}
      </ul>
      {next && <button onClick={() => { setState("loading"); void fetchPage(applied, next); }} className="btn self-start">Afficher la suite</button>}
    </div>
  );
}

function Session() {
  return (
    <div className="flex max-w-2xl flex-col gap-2">
      <h3 className="h2 m-0">Déconnecter partout</h3>
      <p className="m-0 text-[#C9D2DE]">Incrémentez la variable d&apos;environnement <code>SESSION_GENERATION</code> puis redéployez l&apos;app admin : toutes les sessions existantes deviennent invalides.</p>
    </div>
  );
}

export function SettingsTabs({ config, alerts, labels }: { config: Ser<ConfigRow>[]; alerts: Ser<AlertRow>[]; labels: Record<string, string> }) {
  const initial = useSearchParams().get("tab");
  const [tab, setTab] = useState<TabKey>(isTabKey(initial) ? initial : "config");
  return (
    <div className="flex flex-col gap-5">
      <div role="tablist" aria-label="Réglages" className="-mx-4 flex overflow-x-auto [scrollbar-width:none] border-b border-line px-4 md:mx-0 md:px-0">
        {(Object.keys(TABS) as TabKey[]).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => { setTab(t); window.history.replaceState(null, "", t === "config" ? "/settings" : `/settings?tab=${t}`); }}
            className={`min-h-11 shrink-0 border-b-2 px-3 text-sm ${tab === t ? "border-ink text-ink" : "border-transparent text-muted hover:text-ink"}`}>
            {TABS[t]}
          </button>
        ))}
      </div>
      {tab === "config" && (
        <div className="flex flex-col gap-3">
          <p className="m-0 max-w-[70ch] text-muted">Réglages de l&apos;enrichissement Gemini, lus par catalog-service à chaque passage. Chaque changement est inscrit au journal.</p>
          <div className="overflow-hidden rounded-xl border border-line">{config.map((r) => <ConfigField key={r.key} row={r} />)}</div>
        </div>
      )}
      {tab === "alerts" && <Alerts alerts={alerts} labels={labels} />}
      {tab === "journal" && <Journal />}
      {tab === "session" && <Session />}
    </div>
  );
}
