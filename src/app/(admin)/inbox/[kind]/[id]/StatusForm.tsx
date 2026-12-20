"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { STATUSES, type Kind, type Status } from "@/lib/inbox-types";
import { STATUS_LABEL } from "../../labels";

export function StatusForm({ kind, id, status, note }: { kind: Kind; id: string; status: Status; note: string }) {
  const router = useRouter();
  const [s, setS] = useState(status);
  const [n, setN] = useState(note);
  const [msg, setMsg] = useState<string>();

  async function save() {
    setMsg(undefined);
    const res = await fetch("/api/inbox/status", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ kind, id, status: s, note: n }),
    }).catch(() => undefined);
    if (res?.ok) {
      router.refresh();
      setMsg("Enregistré.");
    } else setMsg("Échec de l'enregistrement.");
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); void save(); }} className="space-y-3">
      <label className="block text-sm">
        <span className="mb-1 block font-medium">Statut</span>
        <select value={s} onChange={(e) => setS(e.target.value as Status)} className="rounded-md border border-line bg-card px-2 py-1.5">
          {STATUSES.map((x) => <option key={x} value={x}>{STATUS_LABEL[x]}</option>)}
        </select>
      </label>
      <label className="block text-sm">
        <span className="mb-1 block font-medium">Note interne</span>
        <textarea value={n} onChange={(e) => setN(e.target.value)} maxLength={2000} rows={4}
          className="w-full rounded-md border border-line bg-card p-2" />
      </label>
      <button type="submit" className="rounded-md bg-navy px-4 py-1.5 text-sm text-on-navy">Enregistrer</button>
      {msg && <p role="status" className="text-sm text-muted">{msg}</p>}
    </form>
  );
}
