"use client";

import { useEffect, useRef, useState } from "react";
import { EventPhoto } from "@/components/EventPhoto";
import { Icon } from "@/components/Icon";
import { Empty, IconButton, LevelMark, Section } from "@/components/ui";
import { useEventActions } from "@/components/useEventActions";
import { categoryOf, problemReasons, type CatalogDetail } from "@/lib/catalog-types";
import { pinUntil } from "@/lib/event-action";
import { addDays, paris } from "@/lib/range";
import { pinnedNow, rank } from "./labels";

export type Form = "hide" | "pin" | undefined;
const tz = { timeZone: "Europe/Paris" } as const;
const dateFmt = new Intl.DateTimeFormat("fr-FR", { ...tz, dateStyle: "medium", timeStyle: "short" });
const dayFmt = new Intl.DateTimeFormat("fr-FR", { ...tz, day: "numeric", month: "long" });
const fmt = (d: string | null) => (d ? dateFmt.format(new Date(d)) : "–");
const score = (n: number | null) => (n == null ? "–" : n.toFixed(2).replace(".", ","));
const isHttp = (u?: string | null): u is string => !!u && /^https?:\/\//.test(u);
const ACTION: Record<string, string> = { set_event_hidden: "visibilité", set_event_pin: "épingle", request_reenrich: "relecture Gemini" };
const REASONS = ["Annulé", "Doublon", "Inapproprié", "Autre"];

function HideForm({ busy, onCancel, onHide }: { busy: boolean; onCancel: () => void; onHide: (note: string) => void }) {
  const [reason, setReason] = useState("");
  const [other, setOther] = useState("");
  const note = reason === "Autre" ? other.trim() : reason;
  return (
    <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (note) onHide(note); }}>
      <h3>Pourquoi le masquer ?</h3>
      <div className="flex flex-wrap gap-2">{REASONS.map((r) => <button key={r} type="button" className="btn" aria-pressed={reason === r} onClick={() => setReason(r)}>{r}</button>)}</div>
      {reason === "Autre" && <label className="lbl">Votre raison, gardée au journal<input className="fld" maxLength={500} value={other} onChange={(e) => setOther(e.target.value)} /></label>}
      <div className="stretch flex gap-2"><button type="button" className="btn" onClick={onCancel}>Annuler</button><button type="submit" className="btn btn-primary" disabled={busy || !note}>Masquer du site</button></div>
    </form>
  );
}

function PinForm({ busy, noImage, onCancel, onPin }: { busy: boolean; noImage: boolean; onCancel: () => void; onPin: (until: string) => void }) {
  const { date: today, weekday } = paris();
  const [day, setDay] = useState(addDays(today, 7));
  const until = pinUntil(day);
  return (
    <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (until) onPin(until); }}>
      <h3>Épingler jusqu’à quand ?</h3>
      <div className="flex flex-wrap gap-2">
        {([["Dimanche", (7 - weekday) % 7], ["7 jours", 7], ["30 jours", 30]] as const).map(([text, n]) => <button key={text} type="button" className="btn" aria-pressed={day === addDays(today, n)} onClick={() => setDay(addDays(today, n))}>{text}</button>)}
      </div>
      <label className="lbl">Dernier jour, 90 jours au plus<input type="date" className="fld" value={day} min={today} max={addDays(today, 89)} aria-invalid={!until} onChange={(e) => setDay(e.target.value)} /></label>
      {!until && <p role="alert" className="text-[13px] text-crit">Choisissez une date dans les 90 prochains jours.</p>}
      {noImage && <LevelMark level="warn">Sans image, il ne pourra pas être à l’affiche.</LevelMark>}
      <div className="stretch flex gap-2"><button type="button" className="btn" onClick={onCancel}>Annuler</button><button type="submit" className="btn btn-primary" disabled={busy || !until}>Épingler</button></div>
    </form>
  );
}

function Gemini({ d }: { d: CatalogDetail }) {
  if (!d.enriched_at) return <p className="text-[13px] text-muted">Pas encore lu. Il passera au prochain tour de Gemini.</p>;
  const tags = [...new Set([...(d.norm_categories ?? []).map((c) => categoryOf([c]).label), ...[d.mood_affinities, d.social_contexts, d.semantic_tags].flatMap((l) => l ?? []).map((t) => t.toLowerCase().replace(/_/g, " "))])];
  return (
    <>
      <ul className="flex flex-wrap gap-1.5">{tags.map((t) => <li key={t} className="tag">{t}</li>)}</ul>
      <p className="text-[13px] text-muted">{rank(d.rank_score)}, qualité {score(d.quality_score)}, unicité {score(d.uniqueness_score)}. Lu le {fmt(d.enriched_at)} par {d.enrichment_model ?? "un modèle inconnu"}.</p>
    </>
  );
}

export function Inspector({ id, initialForm, version, onClose, onChanged }: { id: string; initialForm?: Form; version: number; onClose: () => void; onChanged: () => void }) {
  const [d, setD] = useState<CatalogDetail | "error">();
  const [form, setForm] = useState<Form>(initialForm);
  const { busy, run } = useEventActions(onChanged);
  const panel = useRef<HTMLElement>(null);
  const [retry, setRetry] = useState(0);

  // Full screen on small windows: focus follows, so the keyboard and screen readers land in it.
  useEffect(() => { panel.current?.focus({ preventScroll: true }); }, []);
  useEffect(() => {
    let live = true;
    fetch(`/api/catalog/event?id=${encodeURIComponent(id)}`)
      .then((r) => (r.ok ? (r.json() as Promise<CatalogDetail>) : Promise.reject(new Error())))
      .then((x) => live && setD(x)).catch(() => live && setD("error"));
    return () => { live = false; };
  }, [id, version, retry]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !document.querySelector("dialog[open]")) { if (form) setForm(undefined); else onClose(); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, form]);

  const event = d === "error" ? undefined : d;
  return (
    <aside ref={panel} tabIndex={-1} aria-label="Fiche de l’événement" className="detail flex flex-col gap-4 outline-none">
      <div className="flex items-center justify-between gap-2">
        <button type="button" className="btn btn-quiet" onClick={onClose}><Icon name="back" />Fermer</button>
        {event && (
          <div className="flex gap-2">
            {isHttp(event.public_url) && <a className="btn btn-icon" href={event.public_url} target="_blank" rel="noopener noreferrer" aria-label="Voir sur le site" data-tip="Voir sur le site"><Icon name="out" /></a>}
            <IconButton icon="spark" label="Relancer la lecture par Gemini" disabled={busy} onClick={() => void run(id, "reenrich")} />
          </div>
        )}
      </div>
      {!d && <div role="status" aria-label="Chargement" className="flex flex-col gap-3"><div className="skeleton h-48" /><div className="skeleton h-7 w-4/5" /><div className="skeleton h-24" /></div>}
      {d === "error" && <Empty icon="crit" title="Fiche illisible" text="La base de données n’a pas répondu, ou l’événement n’existe plus."><button type="button" className="btn" onClick={() => { setD(undefined); setRetry((n) => n + 1); }}>Réessayer</button></Empty>}
      {event && (
        <>
          <div className="photo aspect-video flex-none"><EventPhoto src={event.image_url} /></div>
          <div>
            <h2 className="text-xl leading-tight tracking-tight">{event.title}</h2>
            <p className="text-muted">{event.venue_name ?? "Lieu inconnu"}{event.zipcode && `, ${event.zipcode}`}<br />{fmt(event.start_date)}</p>
            {event.image_credit && <p className="text-[13px] text-muted">Photo : {event.image_credit}</p>}
          </div>
          {problemReasons(event).length > 0 && <div className="flex flex-col gap-1">{problemReasons(event).map((p) => <LevelMark key={p.text} level={p.bad ? "crit" : "warn"}>{p.text}</LevelMark>)}</div>}

          {form === "hide" && <HideForm busy={busy} onCancel={() => setForm(undefined)} onHide={(note) => void run(id, "hide", { note }, ["unhide"]).then((ok) => ok && setForm(undefined))} />}
          {form === "pin" && <PinForm busy={busy} noImage={!event.has_image} onCancel={() => setForm(undefined)} onPin={(until) => void run(id, "pin", { until }, ["unpin"]).then((ok) => ok && setForm(undefined))} />}
          {!form && (
            <div className="stretch flex flex-wrap gap-2">
              {event.hidden
                ? <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void run(id, "unhide", undefined, ["hide", { note: event.override_note || "Remasqué" }])}><Icon name="eye" />Remettre en ligne</button>
                : <button type="button" className="btn" onClick={() => setForm("hide")}><Icon name="eyeoff" />Masquer</button>}
              {pinnedNow(event)
                ? <button type="button" className="btn" disabled={busy} onClick={() => void run(id, "unpin", undefined, ["pin", { until: event.pinned_until! }])}><Icon name="pin" />Désépingler ({dayFmt.format(new Date(event.pinned_until!))})</button>
                : <button type="button" className="btn" onClick={() => setForm("pin")}><Icon name="pin" />Épingler</button>}
            </div>
          )}

          <Section id="ev-gemini" level="h3" title="Lecture de Gemini"><Gemini d={event} /></Section>
          <Section id="ev-source" level="h3" title="Données source">
            <dl className="grid grid-cols-[130px_1fr] gap-x-3 gap-y-1 text-[13px]">
              {([["Identifiant", event.id], ["Début", fmt(event.start_date)], ["Fin", fmt(event.end_date)], ["Arrondissement", event.arrondissement ?? "–"],
                ["Mis à jour", fmt(event.source_updated_at)], ["Énergie", event.energy_level ?? "–"], ["Environnement", event.environment_fallback ?? "–"]] as const).map(([k, v]) => (
                <div key={k} className="contents"><dt className="text-muted">{k}</dt><dd className="break-words">{String(v)}</dd></div>
              ))}
            </dl>
            {isHttp(event.source_url) && <a className="text-[13px] text-sky hover:underline" href={event.source_url} target="_blank" rel="noopener noreferrer">Voir sur paris.fr</a>}
          </Section>
          <Section id="ev-history" level="h3" title="Historique">
            {!event.history.length && <p className="text-[13px] text-muted">Aucune modification.</p>}
            <ul className="flex flex-col gap-1.5 text-[13px]">
              {event.history.map((h) => <li key={h.id}><span className="text-muted">{fmt(h.at)}</span> {h.actor}, {ACTION[h.action] ?? h.action}{typeof h.details.note === "string" && h.details.note ? ` : ${h.details.note}` : ""}</li>)}
            </ul>
          </Section>
        </>
      )}
    </aside>
  );
}
