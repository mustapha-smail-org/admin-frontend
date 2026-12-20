"use client";

import { useEffect, useRef, useState } from "react";
import { latestFetcher } from "@/lib/latest";
import { MUTE_HOURS, validateConfig } from "@/lib/settings-validate";
import type { AlertRow, AuditRow, ConfigRow } from "@/lib/settings-validate";

type Ser<T> = { [K in keyof T]: T[K] extends Date | null ? string | null : T[K] };
const TABS = ["Configuration", "Alertes", "Journal", "Session"] as const;
const dateFmt = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", dateStyle: "short", timeStyle: "short" });
const when = (d: string | null) => (d ? dateFmt.format(new Date(d)) : "—");

async function post(url: string, body?: unknown): Promise<{ actor?: string; until?: string | null; ok?: boolean } | undefined> {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body ?? {}) }).catch(() => undefined);
  return res?.ok ? ((await res.json().catch(() => ({}))) as { actor?: string; until?: string | null; ok?: boolean }) : undefined;
}

function ConfigField({ row }: { row: Ser<ConfigRow> }) {
  const [value, setValue] = useState(row.value);
  const [saved, setSaved] = useState({ by: row.updated_by, at: row.updated_at });
  const [msg, setMsg] = useState<string>();
  const error = validateConfig(row.key, row.type, value);

  async function save() {
    if (error) return;
    const r = await post("/api/settings/config", { key: row.key, value });
    if (r) {
      setSaved({ by: r.actor ?? null, at: new Date().toISOString() });
      setMsg("Enregistré.");
    } else setMsg("Échec de l'enregistrement.");
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); void save(); }} className="space-y-1 rounded-lg border border-line bg-card p-4">
      <label className="block text-sm">
        <span className="font-medium">{row.key}</span> <span className="text-muted">({row.type})</span>
        <span className="mb-1 block text-muted">{row.description}</span>
        {row.type === "BOOL" ? (
          <select value={value} onChange={(e) => setValue(e.target.value)} className="rounded-md border border-line bg-card px-2 py-1.5">
            <option value="true">true</option>
            <option value="false">false</option>
          </select>
        ) : (
          <input value={value} onChange={(e) => setValue(e.target.value)} aria-invalid={!!error} className="rounded-md border border-line bg-card px-2 py-1.5" />
        )}
      </label>
      {row.key === "enrichment.interval" && <p className="text-xs text-muted">Un délai de PT30M ou plus passe la vérification d&apos;enrichissement au rouge.</p>}
      {error && <p role="alert" className="text-sm text-red">{error}</p>}
      <div className="flex items-center gap-3">
        <button type="submit" disabled={!!error} className="rounded-md bg-navy px-3 py-1 text-sm text-on-navy disabled:opacity-50">Enregistrer</button>
        <span className="text-xs text-muted">Dernière modification : {saved.by ?? "—"} · {when(saved.at)}</span>
        {msg && <span role="status" className="text-sm text-muted">{msg}</span>}
      </div>
    </form>
  );
}

function Alerts({ alerts }: { alerts: Ser<AlertRow>[] }) {
  const [rows, setRows] = useState(alerts);
  const [msg, setMsg] = useState<string>();

  async function mute(key: string, hours: number | null) {
    const r = await post("/api/settings/mute", { key, hours });
    if (r) {
      setRows((all) => all.map((x) => (x.check_key === key ? { ...x, muted_until: r.until ?? null } : x)));
    } else setMsg("Échec.");
  }

  return (
    <div className="space-y-4">
      <ul className="divide-y divide-line rounded-lg border border-line bg-card">
        {rows.map((a) => (
          <li key={a.check_key} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
            <span className="font-medium">{a.check_key}</span>
            <span className="text-muted">{a.status} depuis {when(a.since)}</span>
            <span className="text-muted">{a.muted_until && new Date(a.muted_until) > new Date() ? `muet jusqu'à ${when(a.muted_until)}` : ""}</span>
            <span className="ml-auto flex gap-1">
              {MUTE_HOURS.map((h) => (
                <button key={h} onClick={() => void mute(a.check_key, h)} className="rounded-md border border-line px-2 py-1 hover:border-blue">
                  {h === 168 ? "7 j" : h === 24 ? "24 h" : "1 h"}
                </button>
              ))}
              <button onClick={() => void mute(a.check_key, null)} className="rounded-md border border-line px-2 py-1 hover:border-blue">Réactiver</button>
            </span>
          </li>
        ))}
        {rows.length === 0 && <li className="px-4 py-3 text-sm text-muted">Aucune alerte.</li>}
      </ul>
      <button onClick={async () => setMsg((await post("/api/settings/test-alert"))?.ok ? "Alerte de test envoyée." : "Envoi impossible (Telegram non configuré ou en erreur).")}
        className="rounded-md bg-navy px-4 py-1.5 text-sm text-on-navy">
        Envoyer une alerte de test
      </button>
      {msg && <p role="status" className="text-sm text-muted">{msg}</p>}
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
  const load = useRef(latestFetcher()).current;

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
    void fetchPage(applied);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="space-y-4">
      <form onSubmit={(e) => { e.preventDefault(); setState("loading"); const f = { action, actor }; setApplied(f); void fetchPage(f); }} className="flex flex-wrap gap-2 text-sm">
        <input value={action} onChange={(e) => setAction(e.target.value)} placeholder="Action" maxLength={64} aria-label="Action" className="rounded-md border border-line bg-card px-2 py-1.5" />
        <input value={actor} onChange={(e) => setActor(e.target.value)} placeholder="Acteur" maxLength={64} aria-label="Acteur" className="rounded-md border border-line bg-card px-2 py-1.5" />
        <button type="submit" className="rounded-md bg-navy px-3 py-1.5 text-on-navy">Filtrer</button>
      </form>
      {state === "error" && <p role="alert" className="text-sm text-red">Chargement impossible.</p>}
      {state === "loading" && <p className="text-sm text-muted">Chargement…</p>}
      {state === "ready" && rows.length === 0 && <p className="text-sm text-muted">Aucune entrée.</p>}
      <ul className="divide-y divide-line rounded-lg border border-line bg-card">
        {rows.map((r) => (
          <li key={r.id} className="px-4 py-2 text-sm">
            <span className="text-muted">{when(r.at)}</span> · <span className="font-medium">{r.actor}</span> · {r.action} {r.target}
            <code className="block truncate text-xs text-muted">{JSON.stringify(r.details)}</code>
          </li>
        ))}
      </ul>
      {next && <button onClick={() => { setState("loading"); void fetchPage(applied, next); }} className="rounded-md border border-line px-3 py-1.5 text-sm hover:border-blue">Charger la suite</button>}
    </div>
  );
}

function Session() {
  return (
    <div className="max-w-2xl space-y-2 text-sm">
      <p className="font-medium">Déconnecter partout</p>
      <p>Incrémentez la variable d&apos;environnement <code>SESSION_GENERATION</code> puis redéployez l&apos;app admin : toutes les sessions existantes deviennent invalides.</p>
    </div>
  );
}

export function SettingsTabs({ config, alerts }: { config: Ser<ConfigRow>[]; alerts: Ser<AlertRow>[] }) {
  const [tab, setTab] = useState<(typeof TABS)[number]>("Configuration");
  return (
    <div className="space-y-4">
      <div role="tablist" className="flex gap-1">
        {TABS.map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
            className={`rounded-md border px-3 py-1.5 text-sm ${tab === t ? "border-blue bg-card font-medium" : "border-line text-muted"}`}>
            {t}
          </button>
        ))}
      </div>
      {tab === "Configuration" && <div className="space-y-3">{config.map((r) => <ConfigField key={r.key} row={r} />)}</div>}
      {tab === "Alertes" && <Alerts alerts={alerts} />}
      {tab === "Journal" && <Journal />}
      {tab === "Session" && <Session />}
    </div>
  );
}
