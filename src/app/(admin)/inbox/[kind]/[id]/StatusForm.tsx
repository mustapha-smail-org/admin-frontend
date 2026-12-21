"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useToast } from "@/components/Toast";
import { STATUSES, type Kind, type Status } from "@/lib/inbox-types";
import { INBOX_CHANGED } from "../../InboxList";
import { STATUS_LABEL } from "../../labels";

export function StatusForm({ kind, id, status, note }: { kind: Kind; id: string; status: Status; note: string }) {
  const router = useRouter();
  const toast = useToast();
  const [n, setN] = useState(note);
  const [busy, setBusy] = useState(false);

  async function save(s: Status) {
    setBusy(true);
    const res = await fetch("/api/inbox/status", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind, id, status: s, note: n }),
    }).catch(() => undefined);
    setBusy(false);
    if (!res?.ok) return toast("Échec : statut inchangé, réessayez");
    toast(`Passé à ${STATUS_LABEL[s]}`);
    window.dispatchEvent(new Event(INBOX_CHANGED));
    router.refresh();
  }

  return (
    <form onSubmit={(e) => e.preventDefault()} className="flex flex-col gap-3">
      <label htmlFor="note" className="text-sm">Note interne <span className="text-muted">(jamais montrée au visiteur)</span></label>
      <textarea id="note" value={n} onChange={(e) => setN(e.target.value)} maxLength={2000} rows={3} className="fld" />
      <div role="group" aria-label="Changer le statut" className="flex flex-wrap gap-1.5">
        {STATUSES.map((s) => (
          <button key={s} type="button" disabled={busy} aria-pressed={status === s} onClick={() => void save(s)}
            className={`btn ${status === s ? "border-ink text-ink" : ""} ${s === "RESOLVED" && status !== s ? "btn-primary" : ""}`}>
            {status === s ? `${STATUS_LABEL[s]} (actuel)` : STATUS_LABEL[s]}
          </button>
        ))}
      </div>
    </form>
  );
}
