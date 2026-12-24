"use client";

import { useEffect, useRef, useState } from "react";
import { Dialog } from "@/components/Dialog";
import { Icon } from "@/components/Icon";
import { useToast } from "@/components/Toast";
import { IconButton, Switch } from "@/components/ui";
import { useStored } from "@/components/useStored";
import type { Source } from "@/lib/audience-cache";
import { dayCount, isDay, MAX_DAYS, presetFor, presets, rangeError, shift, spanText, zoomOut, type Range } from "@/lib/range";
import { useRangeNav } from "./useRangeNav";

function readRecent(raw: string): Range[] {
  try {
    const list = JSON.parse(raw) as Range[];
    return list.filter((r) => isDay(r.from) && isDay(r.to)).slice(0, 3);
  } catch { return []; }
}

export function CompareSwitch({ on }: { on: boolean }) {
  const { set } = useRangeNav();
  return <Switch on={on} label="Comparer à la période précédente" onChange={(v) => set("cmp", v ? undefined : "0")} />;
}

function Picker({ range, today, compare, place, onClose }: { range: Range; today: string; compare: boolean; place: React.CSSProperties; onClose: () => void }) {
  const { go } = useRangeNav();
  const [custom, setCustom] = useState(range);
  const [error, setError] = useState<string>();
  const [stored, setStored] = useStored("ranges", "[]");
  const recent = readRecent(stored).filter((r) => !rangeError(r, today));
  const current = presetFor(range, today)?.key;
  const all = presets(today);

  function pick(r: Range) { onClose(); go({ from: r.from, to: r.to }); }
  function submit(e: React.FormEvent) {
    e.preventDefault();
    const why = rangeError(custom, today);
    if (why) return setError(why);
    setStored(JSON.stringify([custom, ...recent.filter((r) => r.from !== custom.from || r.to !== custom.to)].slice(0, 3)));
    pick(custom);
  }

  return (
    <Dialog title="Période" kind="popover" bare onClose={onClose} style={place}>
      <div className="range-grid">
        <div className="flex flex-col gap-4">
          <form noValidate onSubmit={submit} className="flex flex-col gap-3">
            <h3>Plage précise</h3>
            <label className="lbl">Du<input type="date" className="fld" value={custom.from} max={today} onChange={(e) => setCustom({ ...custom, from: e.target.value })} /></label>
            <label className="lbl">Au<input type="date" className="fld" value={custom.to} max={today} onChange={(e) => setCustom({ ...custom, to: e.target.value })} /></label>
            <p role="alert" className="text-[13px] text-crit empty:hidden">{error}</p>
            <button type="submit" className="btn btn-primary">Appliquer</button>
          </form>
          <div className="flex items-center justify-between gap-3 text-[13px]"><span>Comparer à la période précédente</span><CompareSwitch on={compare} /></div>
          {recent.length > 0 && (
            <div>
              <h3>Récentes</h3>
              {recent.map((r) => <button key={r.from + r.to} type="button" className="menu-item text-[13px]" onClick={() => pick(r)}>{spanText(r)}</button>)}
            </div>
          )}
        </div>
        <div className="range-presets flex flex-col gap-2">
          {[...new Set(all.map((p) => p.group))].map((g) => (
            <div key={g} role="group" aria-label={g} className="contents">
              <p className="text-[13px] text-muted">{g}</p>
              <div>
                {all.filter((p) => p.group === g).map((p) => (
                  <button key={p.key} type="button" className="menu-item" aria-pressed={p.key === current} data-first={p.key === (current ?? "today") || undefined} onClick={() => pick(p)}>
                    <span className="flex-1">{p.label}</span>{p.key === current && <Icon name="check" />}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </Dialog>
  );
}

export function RangeBar({ range, today, compare, source }: { range: Range; today: string; compare: boolean; source: Source }) {
  const { go, pending, refresh } = useRangeNav();
  const toast = useToast();
  const button = useRef<HTMLButtonElement>(null);
  const [place, setPlace] = useState<React.CSSProperties>();
  const [loading, setLoading] = useState(false);

  function open() {
    const r = button.current?.getBoundingClientRect();
    if (!r) return;
    const width = document.documentElement.clientWidth;
    // Under its button, kept inside the window.
    const x = Math.max(12, Math.min(width - r.right, width - 12 - Math.min(620, width - 24)));
    setPlace({ "--x": `${x}px`, "--y": `${Math.min(r.bottom + 6, innerHeight / 2)}px` } as React.CSSProperties);
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const field = e.target instanceof HTMLElement && ["INPUT", "SELECT", "TEXTAREA"].includes(e.target.tagName);
      if (e.key.toLowerCase() === "d" && !field && !e.metaKey && !e.ctrlKey && !e.altKey && !document.querySelector("dialog[open]")) { e.preventDefault(); open(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  async function reload() {
    setLoading(true);
    const res = await fetch("/api/audience/refresh", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ source, ...range }) }).catch(() => undefined);
    setLoading(false);
    if (res?.ok) toast("Chiffres à jour");
    else toast(res?.status === 429 ? "Déjà actualisé il y a moins de 5 min" : "Actualisation impossible, les chiffres précédents restent affichés", { bad: res?.status !== 429 });
    if (res?.ok || res?.status === 502) refresh();
  }

  return (
    <div className="flex w-full flex-wrap items-center gap-1.5 sm:w-auto" aria-busy={pending}>
      <IconButton icon="back" label="Période précédente" onClick={() => go(shift(range, -1, today))} />
      <button ref={button} type="button" className="btn order-first w-full sm:order-none sm:w-[210px]" aria-haspopup="dialog" data-tip="Choisir la période (D)" onClick={open}>
        <Icon name="cal" /><span className="flex-1 truncate">{presetFor(range, today)?.label ?? spanText(range)}</span><Icon name="down" className="chev" />
      </button>
      <IconButton icon="next" label="Période suivante" disabled={range.to >= today} onClick={() => go(shift(range, 1, today))} />
      <IconButton icon="zoom" label="Élargir la période" disabled={dayCount(range) >= MAX_DAYS - 1} onClick={() => go(zoomOut(range, today))} />
      <IconButton icon="refresh" label="Actualiser les chiffres" busy={loading || pending} disabled={loading} onClick={() => void reload()} />
      {place && <Picker range={range} today={today} compare={compare} place={place} onClose={() => setPlace(undefined)} />}
    </div>
  );
}
