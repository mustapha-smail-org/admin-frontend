"use client";

import { useState } from "react";
import { Dialog } from "@/components/Dialog";
import { Icon } from "@/components/Icon";
import { IconButton, Section, Select, Switch } from "@/components/ui";
import { DEST_LEVELS, inQuiet, isChatId, MAX_DESTINATIONS, NOTIF_TYPES, type DestLevel, type NotifSettings, type NotifType } from "@/lib/admin-settings";
import { isFailure, post } from "@/lib/client-api";

type Save = (next: NotifSettings, message: string) => Promise<boolean>;
type Props = { doc: NotifSettings; save: Save };
const hh = (h: number) => `${String(h).padStart(2, "0")}:00`;
const HOURS = Array.from({ length: 24 }, (_, h) => h);
const HOUR_OPTIONS = HOURS.map((h) => [h, hh(h)] as const);
const newId = () => crypto.randomUUID().slice(0, 8);

const Line = ({ text, note, on, onChange, label }: { text: string; note?: string; on: boolean; onChange: (v: boolean) => void; label?: string }) => (
  <div className="item"><div className="flex-1">{text}{note && <p className="text-[13px] text-muted">{note}</p>}</div><Switch on={on} label={label ?? text} onChange={onChange} /></div>
);

function Quiet({ doc, save }: Props) {
  const q = doc.quiet;
  const set = (patch: Partial<NotifSettings["quiet"]>, message = "Heures calmes enregistrées") => void save({ ...doc, quiet: { ...q, ...patch } }, message);
  return (
    <Section id="quiet" title="Heures calmes" action={<Switch on={q.on} label="Heures calmes" onChange={(on) => set({ on }, on ? "Heures calmes activées" : "Heures calmes désactivées")} />}>
      <div className="panel flex flex-col gap-3">
        <div role="img" aria-label={q.on ? `Calme de ${hh(q.from)} à ${hh(q.to)}` : "Aucune heure calme"}>
          <div className="flex h-7 gap-0.5">{HOURS.map((h) => { const calm = inQuiet({ ...q, days: "all" }, h, 1); return <i key={h} className={`flex-1 rounded-sm ${calm ? "bg-blue" : "bg-up"}`} data-tip={`${hh(h)}, ${calm ? "calme" : "prévenu"}`} />; })}</div>
          <div className="mt-1 flex justify-between text-[13px] text-muted"><span>00</span><span>06</span><span>12</span><span>18</span><span>24</span></div>
        </div>
        {q.on ? (
          <>
            <div className="flex gap-2">
              <Select label="De" value={q.from} options={HOUR_OPTIONS} onChange={(from) => set({ from })} />
              <Select label="à" value={q.to} options={HOUR_OPTIONS} onChange={(to) => set({ to })} />
            </div>
            <Select label="Jours" value={q.days} options={[["all", "Tous les jours"], ["week", "En semaine"], ["weekend", "Le week-end"]] as const} onChange={(days) => set({ days })} />
            {q.from === q.to && <p className="text-[13px] text-warn">Le début et la fin sont identiques : aucune heure n’est calme.</p>}
            <div className="flex min-h-11 items-center justify-between gap-3">Laisser passer les critiques<Switch on={q.passCritical} label="Laisser passer les critiques" onChange={(passCritical) => set({ passCritical })} /></div>
            <div className="flex min-h-11 items-center justify-between gap-3">Récapitulatif à {hh(q.to)}<Switch on={q.recap} label="Récapitulatif à la fin des heures calmes" onChange={(recap) => set({ recap })} /></div>
          </>
        ) : <p className="text-[13px] text-muted">Vous pouvez être prévenu à toute heure.</p>}
      </div>
    </Section>
  );
}

function AddDestination({ doc, save, onClose }: Props & { onClose: () => void }) {
  const [name, setName] = useState(""), [chat, setChat] = useState("");
  const [level, setLevel] = useState<DestLevel>("all");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return setError("Donnez un nom à cette destination.");
    if (!isChatId(chat.trim())) return setError("L’identifiant est un nombre, souvent précédé d’un tiret.");
    setBusy(true);
    setError(undefined);
    const r = await post<{ ok: boolean }>("/api/settings/test-alert", { chat: chat.trim() });
    if (isFailure(r) || !r.ok) { setBusy(false); return setError("Le message test n’est pas arrivé. Ajoutez d’abord le bot à la conversation, puis vérifiez l’identifiant."); }
    const ok = await save({ ...doc, destinations: [...doc.destinations, { id: newId(), name: name.trim(), chat: chat.trim(), level, on: true }] }, "Message test reçu, destination ajoutée");
    setBusy(false);
    if (ok) onClose(); else setError("La destination n’a pas pu être enregistrée.");
  }
  return (
    <Dialog title="Ajouter une destination" onClose={onClose}>
      <form className="flex flex-col gap-4" noValidate onSubmit={(e) => void submit(e)}>
        <p className="text-muted">Un autre compte ou un groupe Telegram. Ajoutez d’abord le bot à la conversation.</p>
        <label className="lbl">Nom<input className="fld" maxLength={40} placeholder="Groupe équipe" value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label className="lbl">Identifiant de conversation<input className="fld" placeholder="-1001234567890" value={chat} onChange={(e) => setChat(e.target.value)} /></label>
        <Select label="Reçoit" value={level} options={Object.entries(DEST_LEVELS) as [DestLevel, string][]} onChange={setLevel} />
        <p role="alert" className="text-[13px] text-crit empty:hidden">{error}</p>
        <div className="stretch flex gap-2"><button type="button" className="btn" onClick={onClose}>Annuler</button><button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "Envoi du test…" : "Tester et ajouter"}</button></div>
      </form>
    </Dialog>
  );
}

export function Notifications({ doc, save }: Props) {
  const [adding, setAdding] = useState(false);
  const dest = doc.destinations;
  return (
    <div className="flex flex-col gap-8">
      <div className="list"><Line text="Notifications" on={doc.on} label="Toutes les notifications" onChange={(on) => void save({ ...doc, on }, on ? "Notifications actives" : "Notifications coupées")}
        note={doc.on ? "Actives. Tout reste visible dans la régie, même coupé." : "Tout est coupé. Les alertes restent visibles dans la régie."} /></div>
      <div className={`grid items-start gap-8 lg:grid-cols-2 ${doc.on ? "" : "opacity-60"}`}>
        <Section id="types" title="Me prévenir pour">
          <div className="list">
            {(Object.entries(NOTIF_TYPES) as [NotifType, readonly [string, string]][]).map(([k, [text, note]]) => (
              <Line key={k} text={text} note={note} on={doc.types[k]} onChange={(on) => void save({ ...doc, types: { ...doc.types, [k]: on } }, `${text} : ${on ? "activé" : "désactivé"}`)} />
            ))}
          </div>
        </Section>
        <div className="flex flex-col gap-8">
          <Quiet doc={doc} save={save} />
          <Section id="pace" title="Rythme">
            <div className="panel flex flex-col gap-3">
              <Select label="Rappel tant que c’est critique" value={doc.reminder} options={[[6, "Toutes les 6 h"], [24, "Toutes les 24 h"], [0, "Jamais"]] as const} onChange={(reminder) => void save({ ...doc, reminder }, "Rappel enregistré")} />
              <div className="flex min-h-11 items-center justify-between gap-3">Résumé du matin<Switch on={doc.digest.on} label="Résumé du matin" onChange={(on) => void save({ ...doc, digest: { ...doc.digest, on } }, `Résumé du matin ${on ? "activé" : "désactivé"}`)} /></div>
              {doc.digest.on && <Select label="Heure du résumé" value={doc.digest.hour} options={HOUR_OPTIONS} onChange={(hour) => void save({ ...doc, digest: { ...doc.digest, hour } }, "Heure du résumé enregistrée")} />}
            </div>
          </Section>
        </div>
      </div>
      <Section id="destinations" title="Destinations" action={<button type="button" className="btn" disabled={dest.length >= MAX_DESTINATIONS} onClick={() => setAdding(true)}><Icon name="plus" />Ajouter</button>}>
        <ul className="list">
          {dest.map((d) => (
            <li key={d.id} className="item">
              <Icon name="send" className="text-muted" />
              <span className="flex-1"><span className="block truncate">{d.name}</span><span className="text-[13px] text-muted">{d.chat ? `Telegram ${d.chat}` : "Telegram, réglé sur le serveur"}, {DEST_LEVELS[d.level].toLowerCase()}</span></span>
              {dest.length > 1 && <IconButton icon="trash" label={`Supprimer ${d.name}`} className="btn-quiet" onClick={() => void save({ ...doc, destinations: dest.filter((x) => x.id !== d.id) }, "Destination supprimée")} />}
              <Switch on={d.on} label={`Envoyer à ${d.name}`} onChange={(on) => void save({ ...doc, destinations: dest.map((x) => (x.id === d.id ? { ...x, on } : x)) }, `${d.name} : ${on ? "activé" : "coupé"}`)} />
            </li>
          ))}
        </ul>
        {!dest.some((d) => d.on) && <p className="text-[13px] text-warn">Aucune destination active : rien ne sera envoyé.</p>}
      </Section>
      {adding && <AddDestination doc={doc} save={save} onClose={() => setAdding(false)} />}
    </div>
  );
}
