"use client";

import { useState } from "react";
import { useToast } from "@/components/Toast";
import { Section, Switch } from "@/components/ui";
import { isFailure, post } from "@/lib/client-api";
import { validateConfig, type ConfigRow } from "@/lib/settings-validate";

type Row = Pick<ConfigRow, "key" | "type" | "value">;
const PAUSE = "enrichment.soft-paused", INTERVAL = "enrichment.interval";
const FIELD: Record<string, [string, string]> = {
  "enrichment.batch-size": ["Événements par passage", "Entre 1 et 50"],
  "enrichment.daily-budget": ["Appels Gemini par jour", "Entre 0 et 500"],
  [INTERVAL]: ["Délai entre deux passages", "Plus court : le budget du jour part plus vite"],
};
const INTERVALS: Record<string, string> = { PT5M: "5 minutes", PT10M: "10 minutes", PT30M: "30 minutes", PT1H: "1 heure" };

export function Enrichment({ rows }: { rows: Row[] }) {
  const toast = useToast();
  const [saved, setSaved] = useState(() => Object.fromEntries(rows.map((r) => [r.key, r.value])));
  const [values, setValues] = useState(saved);
  const [busy, setBusy] = useState(false);
  const fields = rows.filter((r) => r.key !== PAUSE);
  const errorOf = (r: Row) => validateConfig(r.key, r.type, values[r.key]);
  const changed = fields.filter((r) => values[r.key] !== saved[r.key]);

  async function write(key: string, value: string): Promise<boolean> {
    const r = await post("/api/settings/config", { key, value });
    if (isFailure(r)) { toast(`${FIELD[key]?.[0] ?? "Réglage"} inchangé : ${r.failed}`, { bad: true }); return false; }
    setSaved((s) => ({ ...s, [key]: value }));
    setValues((s) => ({ ...s, [key]: value }));
    return true;
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!changed.length || changed.some(errorOf)) return;
    setBusy(true);
    let ok = true;
    for (const r of changed) ok = (await write(r.key, values[r.key])) && ok;
    setBusy(false);
    if (ok) toast("Réglages enregistrés, pris en compte au prochain passage");
  }
  async function pause(on: boolean) {
    if (await write(PAUSE, String(on))) toast(on ? "Enrichissement en pause" : "Enrichissement actif", { undo: () => void pause(!on) });
  }

  const paused = saved[PAUSE] === "true";
  return (
    <Section id="enrichment" title="Enrichissement Gemini"
      action={PAUSE in saved && <span className="flex items-center gap-3 text-[13px]">{paused ? "En pause" : "Actif"}<Switch on={!paused} label="Enrichissement actif" onChange={(on) => void pause(!on)} /></span>}>
      <form noValidate className="panel flex flex-col gap-4" onSubmit={(e) => void submit(e)}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {fields.map((r) => {
            const error = errorOf(r), [label, hint] = FIELD[r.key] ?? [r.key, ""], hintId = `hint-${r.key}`;
            const common = { className: "fld", value: values[r.key], "aria-describedby": hintId, onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setValues({ ...values, [r.key]: e.target.value }) };
            const options = saved[r.key] in INTERVALS ? INTERVALS : { ...INTERVALS, [saved[r.key]]: saved[r.key] };
            return (
              <label key={r.key} className="lbl">{label}
                {r.key === INTERVAL
                  ? <select {...common}>{Object.entries(options).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
                  : <input {...common} inputMode={r.type === "INT" ? "numeric" : undefined} aria-invalid={!!error} />}
                <span id={hintId} className={error ? "text-crit" : ""}>{error ?? hint}</span>
              </label>
            );
          })}
        </div>
        <button type="submit" className="btn btn-primary self-start" disabled={busy || !changed.length || changed.some((r) => !!errorOf(r))}>{busy ? "Enregistrement…" : "Enregistrer"}</button>
      </form>
    </Section>
  );
}
