"use client";

import { useEffect, useRef, useState } from "react";
import { latestFetcher } from "@/lib/latest";
import { TABS, type CatalogCounts, type CatalogDetail, type CatalogRow, type Tab } from "@/lib/catalog-types";

type Page = { rows: CatalogRow[]; nextCursor?: string; counts?: CatalogCounts };
const TAB_LABEL: Record<Tab, string> = { problems: "Problèmes", unenriched: "Non enrichis", pinned: "Épinglés", hidden: "Masqués", all: "Tous" };
const PIN_DAYS = [7, 30, 90];
const dateFmt = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", dateStyle: "short", timeStyle: "short" });
const fmt = (d: string | null) => (d ? dateFmt.format(new Date(d)) : "—");

const list = (a: string[] | null) => (a?.length ? a.join(", ") : "—");
const num = (n: number | null) => (n === null || n === undefined ? "—" : String(n));
const isHttp = (u: string | null): u is string => !!u && /^https?:\/\//.test(u);
const linkProps = { target: "_blank", rel: "noopener noreferrer", className: "text-blue underline" } as const;

function flags(r: CatalogRow): string[] {
  return [r.hidden && "masqué", r.pinned_until && new Date(r.pinned_until) > new Date() && "épinglé", r.inverted_times && "horaires inversés",
    !r.has_coords && "sans coordonnées", !r.has_image && "sans image", r.enrichment_status !== "ENRICHED" && `enrichissement ${r.enrichment_status}`]
    .filter((x): x is string => !!x);
}

export function CatalogList() {
  const [tab, setTab] = useState<Tab>("problems");
  const [search, setSearch] = useState("");
  const [rows, setRows] = useState<CatalogRow[]>([]);
  const [next, setNext] = useState<string>();
  const [counts, setCounts] = useState<CatalogCounts>();
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [open, setOpen] = useState<string>();
  const [msg, setMsg] = useState<string>();
  const load = useRef(latestFetcher()).current;

  const fetchPage = async (t: Tab, q: string, cursor?: string) => {
    const p = new URLSearchParams({ tab: t, ...(q.trim().length >= 2 && { q: q.trim() }), ...(cursor && { cursor }) });
    try {
      const page = await load<Page>(`/api/catalog?${p}`);
      if (!page) return; // superseded
      setRows((r) => (cursor ? [...r, ...page.rows] : page.rows));
      setNext(page.nextCursor);
      if (page.counts) setCounts(page.counts);
      setState("ready");
    } catch {
      setState("error");
    }
  };

  const reset = (t: Tab, q: string) => {
    setTab(t); setSearch(q); setState("loading"); setRows([]); setNext(undefined);
    void fetchPage(t, q);
  };

  useEffect(() => {
    void fetchPage("problems", "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function act(id: string, action: string, extra: { note?: string; until?: string } = {}): Promise<boolean> {
    setMsg(undefined);
    const res = await fetch("/api/catalog/action", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, action, ...extra }),
    }).catch(() => undefined);
    if (!res?.ok) { setMsg("Échec de l'action."); return false; }
    setMsg(action === "reenrich" ? "Ré-enrichissement demandé." : "Enregistré, visible sur le site sous ~2 min.");
    void fetchPage(tab, search);
    return true;
  }

  const hide = (id: string) => {
    const note = window.prompt("Motif du masquage (obligatoire)")?.trim();
    if (note) void act(id, "hide", { note });
  };
  const pin = (id: string) => {
    const days = Number(window.prompt(`Épingler pendant combien de jours ? (${PIN_DAYS.join(", ")})`, "7"));
    if (PIN_DAYS.includes(days)) void act(id, "pin", { until: new Date(Date.now() + days * 86_400_000).toISOString() });
  };

  return (
    <div className="space-y-4">
      <div role="tablist" className="flex flex-wrap gap-1">
        {TABS.map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => reset(t, search)}
            className={`rounded-md border px-3 py-1.5 text-sm ${tab === t ? "border-blue bg-card font-medium" : "border-line text-muted"}`}>
            {TAB_LABEL[t]}{counts ? ` (${counts[t]})` : ""}
          </button>
        ))}
      </div>
      <label className="block text-sm">
        <span className="sr-only">Rechercher</span>
        <input type="search" value={search} placeholder="Titre ou lieu (2 caractères min.)" onChange={(e) => reset(tab, e.target.value)}
          className="w-full max-w-sm rounded-md border border-line bg-card px-3 py-1.5" />
      </label>

      {msg && <p role="status" className="text-sm text-muted">{msg}</p>}
      {state === "error" && <p role="alert" className="text-sm text-red">Chargement impossible.</p>}
      {state === "loading" && <p className="text-sm text-muted">Chargement…</p>}
      {state === "ready" && rows.length === 0 && <p className="text-sm text-muted">Aucun événement.</p>}

      <ul className="divide-y divide-line rounded-lg border border-line bg-card">
        {rows.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
            <button onClick={() => setOpen(r.id)} className="min-w-0 flex-1 text-left hover:underline">
              <p className="truncate text-sm font-medium">{r.title}</p>
              <p className="truncate text-xs text-muted">{r.venue_name ?? "lieu inconnu"} · {fmt(r.start_date)}</p>
              <p className="mt-1 text-xs text-muted">{flags(r).join(" · ")}</p>
            </button>
            <div className="flex gap-2 text-xs">
              {r.hidden ? <button onClick={() => void act(r.id, "unhide")} className="rounded border border-line px-2 py-1">Réafficher</button>
                : <button onClick={() => hide(r.id)} className="rounded border border-line px-2 py-1">Masquer</button>}
              {r.pinned_until && new Date(r.pinned_until) > new Date()
                ? <button onClick={() => void act(r.id, "unpin")} className="rounded border border-line px-2 py-1">Désépingler</button>
                : <button onClick={() => pin(r.id)} className="rounded border border-line px-2 py-1">Épingler</button>}
              <button onClick={() => void act(r.id, "reenrich")} className="rounded border border-line px-2 py-1">Ré-enrichir</button>
            </div>
          </li>
        ))}
      </ul>

      {next && (
        <button onClick={() => void fetchPage(tab, search, next)} className="rounded-md border border-line px-3 py-1.5 text-sm hover:border-blue">
          Charger la suite
        </button>
      )}
      {open && <Drawer id={open} onClose={() => setOpen(undefined)} />}
    </div>
  );
}

function Drawer({ id, onClose }: { id: string; onClose: () => void }) {
  const [d, setD] = useState<CatalogDetail>();
  const [err, setErr] = useState(false);
  useEffect(() => {
    let live = true;
    fetch(`/api/catalog/event?id=${encodeURIComponent(id)}`)
      .then((r) => (r.ok ? (r.json() as Promise<CatalogDetail>) : Promise.reject(new Error())))
      .then((x) => live && setD(x))
      .catch(() => live && setErr(true));
    return () => { live = false; };
  }, [id]);

  const fields: [string, string][] = d ? [
    ["Identifiant", d.id], ["Début", fmt(d.start_date)], ["Fin", fmt(d.end_date)], ["Lieu", d.venue_name ?? "—"],
    ["Code postal", d.zipcode ?? "—"], ["Mis à jour à la source", fmt(d.source_updated_at)],
    ["Statut d'enrichissement", d.enrichment_status], ["Modèle", d.enrichment_model ?? "—"], ["Enrichi le", fmt(d.enriched_at)],
    ["Dernière tentative", fmt(d.last_attempt_at)], ["Échecs", String(d.enrichment_failures)],
    ["Catégories", list(d.norm_categories)], ["Ambiances", list(d.mood_affinities)], ["Contextes", list(d.social_contexts)],
    ["Tags", list(d.semantic_tags)], ["Énergie", d.energy_level ?? "—"], ["Environnement", d.environment_fallback ?? "—"],
    ["Unicité", num(d.uniqueness_score)], ["Qualité", num(d.quality_score)], ["Rang", num(d.rank_score)], ["Version", num(d.enrichment_version)],
  ] : [];

  return (
    <aside role="dialog" aria-label="Détail de l'événement" className="fixed inset-y-0 right-0 z-20 w-full max-w-md overflow-y-auto border-l border-line bg-card p-5 shadow-xl">
      <button onClick={onClose} className="mb-4 text-sm text-muted hover:underline">Fermer</button>
      {err && <p role="alert" className="text-sm text-red">Chargement impossible.</p>}
      {!d && !err && <p className="text-sm text-muted">Chargement…</p>}
      {d && (
        <div className="space-y-4">
          <h2 className="text-lg font-semibold">{d.title}</h2>
          <dl className="space-y-1 text-sm">
            {fields.map(([k, v]) => <div key={k} className="flex gap-2"><dt className="w-40 shrink-0 text-muted">{k}</dt><dd className="break-all">{v}</dd></div>)}
          </dl>
          <p className="space-x-3 text-sm">
            {d.public_url && <a href={d.public_url} {...linkProps}>Page publique</a>}
            {isHttp(d.source_url) && <a href={d.source_url} {...linkProps}>Source</a>}
          </p>
          {d.override_note && <p className="text-sm"><span className="font-medium">Note : </span>{d.override_note}</p>}
          <div>
            <h3 className="mb-1 text-sm font-medium">Historique</h3>
            {d.history.length === 0 && <p className="text-sm text-muted">Aucune modification.</p>}
            <ul className="space-y-1 text-xs">
              {d.history.map((h) => <li key={h.id}>{fmt(h.at)} · {h.actor} · {h.action} {Object.keys(h.details).length ? JSON.stringify(h.details) : ""}</li>)}
            </ul>
          </div>
        </div>
      )}
    </aside>
  );
}
