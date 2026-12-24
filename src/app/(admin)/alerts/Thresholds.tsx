"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import { LevelMark, Select, Switch } from "@/components/ui";
import { useActions } from "@/components/useActions";
import {
  alertCount, CHECK_DEFS, judge, levelOf, limitsOf, PRESETS, presetOf, show,
  type CheckDef, type ChecksSettings, type Limits, type Metric, type Preset, type Reading,
} from "@/lib/check-defs";

type Save = (next: ChecksSettings, message: string) => Promise<boolean>;
type Drafts = Record<string, Limits>;
const untilFmt = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

// Only what differs from the balanced preset is stored.
function withLimits(s: ChecksSettings, def: CheckDef, drafts: Drafts): ChecksSettings {
  const own = Object.fromEntries(def.metrics.filter((m) => drafts[m.key].join() !== m.presets.Équilibré.join()).map((m) => [m.key, drafts[m.key]]));
  const limits = { ...s.limits, [def.key]: own };
  if (!Object.keys(own).length) delete limits[def.key];
  return { ...s, limits };
}

function Scale({ m, limits, value }: { m: Metric; limits: Limits; value: number }) {
  const at = (v: number) => ((Math.min(m.max, Math.max(m.min, v)) - m.min) / (m.max - m.min)) * 100;
  const [warn, crit] = limits.map(at), high = m.bad === "high";
  const zones: [string, number][] = high ? [["bg-ok", warn], ["bg-warn", crit - warn], ["bg-crit", 100 - crit]] : [["bg-crit", crit], ["bg-warn", warn - crit], ["bg-ok", 100 - warn]];
  return (
    <div className="relative py-1.5" aria-hidden="true">
      <div className="flex h-2 overflow-hidden rounded-full">{zones.map(([color, width]) => <i key={color} className={`${color} opacity-80`} style={{ width: `${width}%` }} />)}</div>
      <i className="absolute inset-y-0 w-[3px] rounded-sm bg-ink outline outline-2 outline-card" style={{ left: `calc(${at(value)}% - 1px)` }} />
    </div>
  );
}

function MetricEditor({ m, limits, value, onChange }: { m: Metric; limits: Limits; value?: number; onChange: (l: Limits) => void }) {
  const word = m.bad === "high" ? "à partir de" : "sous";
  // Pushing one limit past the other moves both: "critique" never comes before "à surveiller".
  function set(i: 0 | 1, v: number) {
    const next: Limits = [...limits];
    next[i] = v;
    const crossed = m.bad === "high" ? next[0] > next[1] : next[0] < next[1];
    onChange(crossed ? [v, v] : next);
  }
  return (
    <section className="flex flex-col gap-1">
      <div className="flex items-center justify-between gap-3">
        <h3>{m.label}</h3>
        {value === undefined ? <span className="text-[13px] text-muted">pas de mesure</span> : <span className="flex items-center gap-2">{show(value, m.unit)}<LevelMark level={levelOf(m, limits, value)} /></span>}
      </div>
      {value !== undefined && <Scale m={m} limits={limits} value={value} />}
      <div className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
        {([["warn", "À surveiller"], ["crit", "Critique"]] as const).map(([level, text], i) => (
          <label key={level} className="lbl">
            <span className="flex items-center gap-1.5"><Icon name={level} className={level === "warn" ? "text-warn" : "text-crit"} />{text} {word} <strong className="text-ink">{show(limits[i], m.unit)}</strong></span>
            <input type="range" min={m.min} max={m.max} step={m.step} value={limits[i]} aria-valuetext={show(limits[i], m.unit)} onChange={(e) => set(i as 0 | 1, Number(e.target.value))} />
          </label>
        ))}
      </div>
    </section>
  );
}

function Editor({ def, settings, reading, past, mutedUntil, onSaved, save }: {
  def: CheckDef; settings: ChecksSettings; reading?: Reading; past: Reading[]; mutedUntil?: string; onSaved: () => void; save: Save;
}) {
  const [drafts, setDrafts] = useState<Drafts>(() => Object.fromEntries(def.metrics.map((m) => [m.key, limitsOf(settings, def.key, m)])));
  const { mute } = useActions();
  const draft = withLimits(settings, def, drafts), preset = presetOf(def, draft);
  const changed = JSON.stringify(draft.limits) !== JSON.stringify(settings.limits);
  const n = alertCount(def, past, { ...draft, off: [] });
  const use = (p: Preset) => setDrafts(Object.fromEntries(def.metrics.map((m) => [m.key, m.presets[p]])));

  return (
    <div className="flex flex-col gap-4 px-4 pb-5 pt-1">
      {!!reading?.facts?.length && (
        <section className="panel flex flex-col gap-3">
          <div><h3>Ce qui s’est passé</h3><p className="text-[13px] text-muted">{reading.detail}</p></div>
          <dl className="flex flex-col gap-2">
            {reading.facts.map(([label, value]) => <div key={label} className="flex flex-wrap justify-between gap-x-6"><dt className="text-muted">{label}</dt><dd>{value}</dd></div>)}
          </dl>
          {def.help && <p className="text-[13px] text-muted">{def.help}</p>}
        </section>
      )}
      {def.metrics.length > 0 && (
        <div className="flex flex-wrap items-center gap-3">
          <div role="group" aria-label="Sensibilité" className="segmented">{PRESETS.map((p) => <button key={p} type="button" aria-pressed={p === preset} onClick={() => use(p)}>{p}</button>)}</div>
          {!preset && <span className="text-[13px] text-muted">Réglage sur mesure</span>}
        </div>
      )}
      {def.metrics.map((m) => <MetricEditor key={m.key} m={m} limits={drafts[m.key]} value={reading?.values[m.key]} onChange={(l) => setDrafts({ ...drafts, [m.key]: l })} />)}
      {def.fixed && <p className="text-[13px] text-muted">{def.fixed}</p>}
      <p>{past.length < 4 ? "L’historique est encore trop court pour estimer le nombre d’alertes." : n ? <>Avec ce réglage, vous auriez reçu <strong>{n} alerte{n > 1 ? "s" : ""}</strong> ces dernières 24 h.</> : <>Avec ce réglage, <strong>aucune alerte</strong> ces dernières 24 h.</>}</p>
      {mutedUntil && <p className="text-[13px] text-warn">Alerte coupée jusqu’à {untilFmt.format(new Date(mutedUntil))}.</p>}
      <div className="stretch flex flex-wrap gap-2">
        {def.metrics.length > 0 && <button type="button" className="btn btn-primary" disabled={!changed} onClick={() => void save(draft, `Seuils de « ${def.label} » enregistrés`).then((ok) => ok && onSaved())}>Enregistrer</button>}
        {mutedUntil
          ? <button type="button" className="btn" onClick={() => void mute(def.key, def.label, null)}><Icon name="bell" />Réactiver l’alerte</button>
          : <button type="button" className="btn" onClick={() => void mute(def.key, def.label, 24)}><Icon name="mute" />Couper 24 h</button>}
        {!def.href.startsWith("/alerts") && <Link href={def.href} className="btn">Aller voir</Link>}
      </div>
    </div>
  );
}

export function Thresholds({ doc, save, readings, past, mutedUntil, open: asked }: {
  doc: ChecksSettings; save: Save; readings: Record<string, Reading>; past: Record<string, Reading[]>; mutedUntil: Record<string, string>; open?: string;
}) {
  const row = useRef<HTMLLIElement>(null);
  const open = (key?: string) => window.history.replaceState(null, "", key ? `/alerts?check=${key}` : "/alerts");
  useEffect(() => { row.current?.scrollIntoView({ block: "nearest" }); }, [asked]);

  return (
    <div className="flex flex-col gap-4">
      <div className="panel flex flex-wrap items-center justify-between gap-3">
        <div className="flex-[1_1_240px]"><strong className="font-medium">Attendre une confirmation</strong><p className="text-[13px] text-muted">Un contrôle raté une seule fois ne vous dérange pas. Ils passent toutes les 15 min.</p></div>
        <div className="flex-[1_1_200px]">
          <Select hideLabel label="Confirmation" value={doc.confirm} onChange={(confirm) => void save({ ...doc, confirm }, "Confirmation enregistrée")}
            options={[[1, "Dès le premier échec"], [2, "2 échecs de suite"], [3, "3 échecs de suite"]] as const} />
        </div>
      </div>
      <ul className="list">
        {CHECK_DEFS.map((def) => {
          const isOpen = asked === def.key, on = !doc.off.includes(def.key), r = readings[def.key];
          const j = judge(def, r ?? { values: {}, unknown: "pas encore mesuré" }, doc);
          return (
            <li key={def.key} ref={isOpen ? row : undefined}>
              <div className="flex items-center pe-4">
                <button type="button" className="item item-link" aria-expanded={isOpen} onClick={() => open(isOpen ? undefined : def.key)}>
                  <Icon name="down" className="chev" />
                  <span className="flex-1"><strong className="font-medium">{def.label}</strong><span className="block truncate text-[13px] text-muted">{on ? `${def.metrics.length ? `${presetOf(def, doc) ?? "Sur mesure"}, ` : ""}${j.value}` : "Vous ne serez pas prévenu"}</span></span>
                  <LevelMark level={j.level} />
                </button>
                <Switch on={on} label={`Surveiller ${def.label}`} onChange={(v) => void save({ ...doc, off: v ? doc.off.filter((k) => k !== def.key) : [...doc.off, def.key] }, `${def.label} : ${v ? "surveillé" : "plus surveillé"}`)} />
              </div>
              {isOpen && <Editor key={JSON.stringify(doc.limits[def.key] ?? null)} def={def} settings={doc} reading={r} past={past[def.key] ?? []} mutedUntil={mutedUntil[def.key]} save={save} onSaved={() => open()} />}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
