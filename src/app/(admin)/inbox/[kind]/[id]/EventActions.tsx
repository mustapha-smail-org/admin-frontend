"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useToast } from "@/components/Toast";
import { DONE, eventAction } from "@/lib/event-action";
import { TYPE_LABEL } from "@/lib/inbox-types";
import { INBOX_CHANGED } from "../../InboxList";

const ADVICE: Record<string, string> = {
  EVENT_CANCELLED: "Vérifiez sur paris.fr, puis masquez l'événement s'il est bien annulé.",
  INCORRECT_INFORMATION: "Les données viennent de paris.fr : corrigez à la source si possible, ou relancez l'enrichissement si c'est la lecture de Gemini qui est fausse.",
  BROKEN_LINK: "Ouvrez la page sur le site et testez le lien. S'il vient de paris.fr, il reviendra au prochain import.",
  INAPPROPRIATE_CONTENT: "Lisez la fiche et masquez-la si le signalement est fondé.",
};

export function EventActions({ reportId, type, eventId, publicUrl, resolved }: { reportId: string; type: string; eventId: string; publicUrl?: string; resolved: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  async function hideAndResolve() {
    setBusy(true);
    const note = `Signalement #${reportId} : ${TYPE_LABEL[type] ?? type}`;
    const hidden = await eventAction(eventId, "hide", { note });
    const res = hidden && await fetch("/api/inbox/status", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ kind: "report", id: reportId, status: "RESOLVED" }),
    }).catch(() => undefined);
    setBusy(false);
    toast(!hidden ? "Échec : l'événement est toujours en ligne" : res && res.ok ? "Masqué et résolu" : "Masqué, mais le signalement n'a pas pu passer à Résolu");
    if (!hidden) return;
    window.dispatchEvent(new Event(INBOX_CHANGED));
    router.refresh();
  }

  async function reenrich() {
    setBusy(true);
    const ok = await eventAction(eventId, "reenrich");
    setBusy(false);
    toast(ok ? DONE.reenrich : "Échec : rien n'a changé, réessayez");
  }

  return (
    <section aria-labelledby="ev-h" className="flex flex-col gap-3 rounded-xl border border-line-strong p-4">
      <h3 id="ev-h" className="h2 m-0">Événement concerné</h3>
      {ADVICE[type] && <p className="m-0 text-sm text-[#C9D2DE]">{ADVICE[type]}</p>}
      <div className="flex flex-wrap gap-1.5">
        {!resolved && <button disabled={busy} onClick={() => void hideAndResolve()} className="btn btn-danger">Masquer et résoudre</button>}
        <button disabled={busy} onClick={() => void reenrich()} className="btn">Ré-enrichir</button>
        <Link href={`/catalog?event=${encodeURIComponent(eventId)}`} className="btn">Ouvrir dans le catalogue</Link>
        {publicUrl && <a href={publicUrl} target="_blank" rel="noopener noreferrer" className="btn">Voir sur le site</a>}
      </div>
    </section>
  );
}
