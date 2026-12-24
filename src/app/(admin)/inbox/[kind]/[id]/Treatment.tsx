"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Dialog } from "@/components/Dialog";
import { Icon } from "@/components/Icon";
import { useToast } from "@/components/Toast";
import { IconButton } from "@/components/ui";
import { useEventActions } from "@/components/useEventActions";
import { isFailure, post } from "@/lib/client-api";
import { eventAction } from "@/lib/event-action";
import { TYPE_LABEL, type Kind, type Status } from "@/lib/inbox-types";
import { INBOX_CHANGED } from "../../InboxFrame";
import { STATUS_LABEL } from "../../labels";

export function EventButtons({ eventId }: { eventId: string }) {
  const { busy, run } = useEventActions(() => {});
  return (
    <>
      <Link href={`/catalog?tab=all&event=${encodeURIComponent(eventId)}`} className="btn btn-icon btn-quiet" aria-label="Ouvrir dans le catalogue" data-tip="Ouvrir dans le catalogue"><Icon name="grid" /></Link>
      <IconButton icon="spark" label="Relancer la lecture par Gemini" className="btn-quiet" disabled={busy} onClick={() => void run(eventId, "reenrich")} />
    </>
  );
}

// eventId: the reported event, when it is still on the site.
export function Treatment({ kind, id, type, status, note, eventId }: { kind: Kind; id: string; type: string; status: Status; note: string; eventId?: string }) {
  const router = useRouter();
  const toast = useToast();
  const [text, setText] = useState(note);
  const [busy, setBusy] = useState(false);
  const [menu, setMenu] = useState(false);

  const refresh = () => { window.dispatchEvent(new Event(INBOX_CHANGED)); router.refresh(); };
  async function set(to: Status): Promise<boolean> {
    const r = await post("/api/inbox/status", { kind, id, status: to, note: text });
    if (isFailure(r)) toast(`Statut inchangé : ${r.failed}`, { bad: true });
    return !isFailure(r);
  }
  async function save(to: Status) {
    setMenu(false);
    setBusy(true);
    const ok = await set(to);
    setBusy(false);
    if (!ok) return;
    refresh();
    if (to === status) toast("Note enregistrée");
    else toast(`Passé à « ${STATUS_LABEL[to]} »`, { undo: () => void set(status).then((back) => back && refresh()) });
  }
  async function hideAndResolve() {
    if (!eventId) return;
    setBusy(true);
    const hidden = await eventAction(eventId, "hide", { note: `Signalement #${id} : ${TYPE_LABEL[type] ?? type}` });
    const resolved = hidden && await set("RESOLVED");
    setBusy(false);
    if (!hidden) return toast("L’événement est toujours en ligne : le service n’a pas répondu", { bad: true });
    refresh();
    toast(resolved ? "Événement masqué, signalement résolu" : "Événement masqué, mais le signalement reste ouvert", {
      bad: !resolved,
      undo: () => void Promise.all([eventAction(eventId, "unhide"), resolved ? set(status) : true]).then(([back]) => { refresh(); toast(back ? "Événement remis en ligne" : "L’événement est toujours masqué : réessayez depuis le catalogue", { bad: !back }); }),
    });
  }

  const closed = status === "RESOLVED" || status === "DISMISSED", canHide = kind === "report" && eventId && type !== "BROKEN_LINK";
  return (
    <>
      <label className="lbl">Note interne, jamais montrée au visiteur<textarea className="fld" value={text} maxLength={2000} onChange={(e) => setText(e.target.value)} /></label>
      <div className="stretch flex flex-wrap gap-2">
        {closed
          ? <button type="button" className="btn" disabled={busy} onClick={() => void save("OPEN")}>Rouvrir</button>
          : (
            <>
              {canHide && <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void hideAndResolve()}><Icon name="eyeoff" />Masquer et résoudre</button>}
              <button type="button" className={`btn ${canHide ? "" : "btn-primary"}`} disabled={busy} onClick={() => void save("RESOLVED")}><Icon name="check" />Résoudre</button>
              <IconButton icon="more" label="Autres statuts" aria-haspopup="dialog" disabled={busy} onClick={() => setMenu(true)} />
            </>
          )}
        {text !== note && <button type="button" className="btn" disabled={busy} onClick={() => void save(status)}>Enregistrer la note</button>}
      </div>
      {menu && (
        <Dialog title="Changer le statut" onClose={() => setMenu(false)}>
          <button type="button" className="menu-item" onClick={() => void save(status === "IN_REVIEW" ? "OPEN" : "IN_REVIEW")}><Icon name="clock" />{status === "IN_REVIEW" ? "Ouvert" : "En cours"}</button>
          <button type="button" className="menu-item" onClick={() => void save("DISMISSED")}><Icon name="off" />Écarter</button>
        </Dialog>
      )}
    </>
  );
}
