"use client";

import { useEffect, useRef, useState } from "react";
import { useToast } from "@/components/Toast";
import { categoryOf, problemReasons, type CatalogDetail } from "@/lib/catalog-types";
import { DONE, eventAction, pinUntil, type EventAction } from "@/lib/event-action";

const tz = { timeZone: "Europe/Paris" } as const;
const dateFmt = new Intl.DateTimeFormat("fr-FR", { ...tz, dateStyle: "medium", timeStyle: "short" });
const dayFmt = new Intl.DateTimeFormat("fr-FR", { ...tz, day: "numeric", month: "long" });
const fmt = (d: string | null) => (d ? dateFmt.format(new Date(d)) : "–");
const isoDay = (d: Date) => d.toISOString().slice(0, 10);
const score = (n: number | null) => (n == null ? "–" : n.toFixed(2).replace(".", ","));
const isHttp = (u: string | null): u is string => !!u && /^https?:\/\//.test(u);
const ACTION: Record<string, string> = {
  set_event_hidden: "visibilité", set_event_pin: "épingle", request_reenrich: "ré-enrichissement",
};

function Tags({ items }: { items: string[] | null }) {
  if (!items?.length) return <span className="text-muted">–</span>;
  return <span className="flex flex-wrap gap-1">{items.map((t) => <span key={t} className="rounded-full border border-line-strong px-2 py-0.5 text-xs text-[#C9D2DE]">{t.toLowerCase().replace(/_/g, " ")}</span>)}</span>;
}

export function Inspector({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const toast = useToast();
  const [d, setD] = useState<CatalogDetail>();
  const [err, setErr] = useState(false);
  const [form, setForm] = useState<"hide" | "pin">();
  const [note, setNote] = useState("");
  const [day, setDay] = useState(() => isoDay(new Date(Date.now() + 7 * 86_400_000)));
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);
  const noteRef = useRef<HTMLInputElement>(null);
  // Opening the hide form moves focus to its reason field.
  useEffect(() => { if (form === "hide") noteRef.current?.focus(); }, [form]);
  const [range] = useState(() => ({ min: isoDay(new Date()), max: isoDay(new Date(Date.now() + 89 * 86_400_000)) }));

  useEffect(() => {
    let live = true;
    fetch(`/api/catalog/event?id=${encodeURIComponent(id)}`)
      .then((r) => (r.ok ? (r.json() as Promise<CatalogDetail>) : Promise.reject(new Error())))
      .then((x) => live && setD(x))
      .catch(() => live && setErr(true));
    return () => { live = false; };
  }, [id, version]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function run(action: EventAction, extra?: { note?: string; until?: string }) {
    setBusy(true);
    const ok = await eventAction(id, action, extra);
    setBusy(false);
    toast(ok ? DONE[action] : "Échec : rien n'a changé, réessayez");
    if (!ok) return;
    setForm(undefined); setNote("");
    setVersion((v) => v + 1);
    onChanged();
  }

  const pinned = d?.pinned_until && new Date(d.pinned_until) > new Date();
  const until = pinUntil(day);
  const cat = categoryOf(d?.norm_categories);

  return (
    <aside aria-label="Détail de l'événement" className="fixed inset-0 z-30 overflow-y-auto bg-surface p-4 pb-28 md:sticky md:inset-auto md:top-6 md:z-auto md:max-h-[calc(100vh-48px)] md:w-[380px] md:shrink-0 md:rounded-xl md:border md:border-line md:bg-card md:p-5 md:pb-5">
      <button onClick={onClose} className="btn mb-4 min-h-11 md:min-h-9">Fermer <kbd className="hidden md:inline">Échap</kbd></button>
      {err && <p role="alert" className="text-alert">Chargement impossible. Fermez et rouvrez l&apos;événement.</p>}
      {!d && !err && <p className="text-muted">Chargement…</p>}
      {d && (
        <div className="flex flex-col gap-5">
          <div className="flex h-28 items-end rounded-lg p-3" style={{ background: `linear-gradient(160deg, ${cat.color}, #06162B)` }}>
            <span className="text-xs text-[#C9D2DE]">{cat.label}{d.has_image ? "" : " · sans image"}</span>
          </div>
          <div>
            <h2 className="m-0 text-xl font-semibold leading-tight">{d.title}</h2>
            <p className="mt-1 text-sm text-muted">{d.venue_name ?? "Lieu inconnu"}, {fmt(d.start_date)}</p>
          </div>

          {problemReasons(d).length > 0 && (
            <ul className="m-0 flex list-none flex-col gap-1 p-0 text-sm">
              {problemReasons(d).map((p) => <li key={p.text} className={p.bad ? "text-alert" : "text-amber"}>{p.text}</li>)}
            </ul>
          )}

          <div className="flex flex-wrap gap-1.5">
            {d.hidden
              ? <button disabled={busy} onClick={() => void run("unhide")} className="btn">Remettre en ligne</button>
              : <button disabled={busy} onClick={() => setForm(form === "hide" ? undefined : "hide")} aria-expanded={form === "hide"} className="btn btn-danger">Masquer</button>}
            {pinned
              ? <button disabled={busy} onClick={() => void run("unpin")} className="btn">Désépingler (jusqu&apos;au {dayFmt.format(new Date(d.pinned_until!))})</button>
              : <button disabled={busy} onClick={() => setForm(form === "pin" ? undefined : "pin")} aria-expanded={form === "pin"} className="btn">Épingler</button>}
            <button disabled={busy} onClick={() => void run("reenrich")} className="btn">Ré-enrichir</button>
          </div>

          {form === "hide" && (
            <form onSubmit={(e) => { e.preventDefault(); if (note.trim()) void run("hide", { note: note.trim() }); }} className="flex flex-col gap-2 rounded-lg border border-line-strong p-3">
              <label htmlFor="hide-note" className="text-sm">Pourquoi le masquer ? <span className="text-muted">(gardé au journal)</span></label>
              <input id="hide-note" ref={noteRef} required maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Annulé par l'organisateur" className="fld" />
              <button type="submit" disabled={busy || !note.trim()} className="btn btn-primary self-start">Masquer du site</button>
            </form>
          )}
          {form === "pin" && (
            <form onSubmit={(e) => { e.preventDefault(); if (until) void run("pin", { until }); }} className="flex flex-col gap-2 rounded-lg border border-line-strong p-3">
              <label htmlFor="pin-day" className="text-sm">Épinglé en tête jusqu&apos;au</label>
              <input id="pin-day" type="date" value={day} min={range.min} max={range.max}
                onChange={(e) => setDay(e.target.value)} className="fld" aria-describedby="pin-hint" />
              <p id="pin-hint" className={`m-0 text-xs ${until ? "text-muted" : "text-alert"}`}>{until ? "90 jours au plus." : "Choisissez une date dans les 90 prochains jours."}</p>
              {!d.has_image && <p className="m-0 text-xs text-amber">Sans image, il ne pourra pas être l&apos;événement à la une de l&apos;accueil.</p>}
              <button type="submit" disabled={busy || !until} className="btn btn-primary self-start">Épingler</button>
            </form>
          )}

          <section aria-labelledby="ai-h">
            <h3 id="ai-h" className="h2 mb-2">Lecture de Gemini</h3>
            <dl className="m-0 grid grid-cols-[110px_1fr] gap-x-3 gap-y-2 text-sm">
              <dt className="text-muted">Catégories</dt><dd className="m-0"><Tags items={d.norm_categories} /></dd>
              <dt className="text-muted">Ambiances</dt><dd className="m-0"><Tags items={d.mood_affinities} /></dd>
              <dt className="text-muted">Pour qui</dt><dd className="m-0"><Tags items={d.social_contexts} /></dd>
              <dt className="text-muted">Mots-clés</dt><dd className="m-0"><Tags items={d.semantic_tags} /></dd>
              <dt className="text-muted">Notes</dt>
              <dd className="m-0">rang {score(d.rank_score)}, qualité {score(d.quality_score)}, unicité {score(d.uniqueness_score)}</dd>
              <dt className="text-muted">Passage</dt>
              <dd className="m-0 text-[#C9D2DE]">{d.enriched_at ? `${fmt(d.enriched_at)}, ${d.enrichment_model ?? "modèle inconnu"}` : "jamais"}{d.enrichment_failures ? `, ${d.enrichment_failures} échec(s)` : ""}</dd>
            </dl>
          </section>

          <p className="m-0 flex flex-wrap gap-4 text-sm">
            {d.public_url && <a href={d.public_url} target="_blank" rel="noopener noreferrer" className="text-[#8FB8F5]">Voir sur le site</a>}
            {isHttp(d.source_url) && <a href={d.source_url} target="_blank" rel="noopener noreferrer" className="text-[#8FB8F5]">Voir sur paris.fr</a>}
          </p>

          <details className="text-sm">
            <summary className="cursor-pointer py-1 text-[#C9D2DE]">Données source</summary>
            <dl className="mt-2 grid grid-cols-[130px_1fr] gap-x-3 gap-y-1">
              {([["Identifiant", d.id], ["Début", fmt(d.start_date)], ["Fin", fmt(d.end_date)], ["Code postal", d.zipcode ?? "–"],
                ["Arrondissement", d.arrondissement ?? "–"], ["Mis à jour", fmt(d.source_updated_at)], ["Énergie", d.energy_level ?? "–"],
                ["Environnement", d.environment_fallback ?? "–"], ["Version", d.enrichment_version ?? "–"]] as const).map(([k, v]) => (
                <div key={k} className="contents"><dt className="text-muted">{k}</dt><dd className="m-0 break-all">{String(v)}</dd></div>
              ))}
            </dl>
          </details>

          <section aria-labelledby="hist-h">
            <h3 id="hist-h" className="h2 mb-2">Historique</h3>
            {d.history.length === 0 ? <p className="m-0 text-sm text-muted">Aucune modification.</p> : (
              <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-sm">
                {d.history.map((h) => (
                  <li key={h.id} className="text-[#C9D2DE]"><span className="text-muted">{fmt(h.at)}</span> {h.actor}, {ACTION[h.action] ?? h.action}
                    {typeof h.details.note === "string" && h.details.note ? ` : ${h.details.note}` : ""}</li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </aside>
  );
}
