"use client";

import { useState } from "react";
import { Dialog } from "@/components/Dialog";
import { Icon } from "@/components/Icon";
import { Empty, IconButton, Select, Switch } from "@/components/ui";
import { isChange, MAX_RULES, RULE_METRICS, RULE_OPS, ruleText, type NotifSettings, type RuleMetric, type RuleOp } from "@/lib/admin-settings";

type Props = { doc: NotifSettings; save: (next: NotifSettings, message: string) => Promise<boolean> };

function Create({ doc, save, onClose }: Props & { onClose: () => void }) {
  const [metric, setMetric] = useState<RuleMetric>("visitors");
  const [op, setOp] = useState<RuleOp>("drop");
  const [raw, setRaw] = useState("40");
  const [error, setError] = useState<string>();
  const ops = (Object.entries(RULE_OPS) as [RuleOp, string][]).filter(([k]) => RULE_METRICS[metric].change || !isChange(k));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const value = Number(raw.replace(",", "."));
    if (!(value > 0 && value <= 1_000_000)) return setError("Entrez un nombre plus grand que 0.");
    if (op === "drop" && value >= 100) return setError("Une baisse reste sous 100 %.");
    const ok = await save({ ...doc, rules: [...doc.rules, { id: crypto.randomUUID().slice(0, 8), metric, op, value, on: true }] }, "Alerte créée");
    if (ok) onClose(); else setError("L’alerte n’a pas pu être enregistrée.");
  }
  return (
    <Dialog title="Créer une alerte" onClose={onClose}>
      <form className="flex flex-col gap-4" noValidate onSubmit={(e) => void submit(e)}>
        <Select label="Me prévenir quand" value={metric} options={(Object.keys(RULE_METRICS) as RuleMetric[]).map((k) => [k, RULE_METRICS[k].label] as const)}
          onChange={(m) => { setMetric(m); if (!RULE_METRICS[m].change && isChange(op)) setOp("above"); }} />
        <div className="flex items-end gap-2">
          <Select label="Condition" value={op} options={ops} onChange={setOp} />
          <label className="lbl w-28">{isChange(op) ? "Valeur, en %" : "Valeur"}<input className="fld" inputMode="decimal" value={raw} onChange={(e) => setRaw(e.target.value)} /></label>
        </div>
        <p role="alert" className="text-[13px] text-crit empty:hidden">{error}</p>
        <p className="text-[13px] text-muted">{RULE_METRICS[metric].change ? "Regarde le dernier jour complet. Une baisse ou une hausse se compare à la moyenne des 7 jours d’avant." : "Vérifiée à chaque contrôle, toutes les 15 min."}</p>
        <div className="stretch flex gap-2"><button type="button" className="btn" onClick={onClose}>Annuler</button><button type="submit" className="btn btn-primary">Créer l’alerte</button></div>
      </form>
    </Dialog>
  );
}

export function Rules({ doc, save, creating }: Props & { creating: boolean }) {
  // The open form lives in the URL so the palette can open it.
  const open = (on: boolean) => window.history.replaceState(null, "", `/alerts?tab=rules${on ? "&new=1" : ""}`);
  const set = (rules: NotifSettings["rules"], message: string) => void save({ ...doc, rules }, message);
  const add = <button type="button" className="btn btn-primary" disabled={doc.rules.length >= MAX_RULES} onClick={() => open(true)}><Icon name="plus" />Créer une alerte</button>;
  return (
    <div className="flex flex-col gap-4">
      {doc.rules.length === 0 ? <Empty icon="bell" title="Aucune alerte perso" text="Par exemple : me prévenir si les visiteurs baissent de plus de 40 %.">{add}</Empty> : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-muted">Vos propres règles, en plus des contrôles.</p>{add}</div>
          <ul className="list">
            {doc.rules.map((r) => (
              <li key={r.id} className="item">
                <span className="flex-1">{ruleText(r)}</span>
                <IconButton icon="trash" label="Supprimer cette alerte" className="btn-quiet" onClick={() => set(doc.rules.filter((x) => x.id !== r.id), "Alerte supprimée")} />
                <Switch on={r.on} label={ruleText(r)} onChange={(on) => set(doc.rules.map((x) => (x.id === r.id ? { ...x, on } : x)), on ? "Alerte activée" : "Alerte désactivée")} />
              </li>
            ))}
          </ul>
        </>
      )}
      {creating && <Create doc={doc} save={save} onClose={() => open(false)} />}
    </div>
  );
}
