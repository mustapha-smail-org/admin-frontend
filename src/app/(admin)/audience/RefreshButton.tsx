"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function RefreshButton({ source }: { source: "ga" | "gsc" }) {
  const router = useRouter();
  const [msg, setMsg] = useState<string>();
  async function go() {
    const res = await fetch("/api/audience/refresh", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ source }) }).catch(() => undefined);
    if (res?.ok) { setMsg(undefined); router.refresh(); }
    else setMsg(res?.status === 429 ? "Déjà actualisé il y a moins de 5 min." : "Échec de l'actualisation.");
  }
  return (
    <span className="text-xs">
      <button type="button" onClick={go} className="rounded border border-line px-2 py-1 hover:border-blue">Actualiser</button>
      {msg && <span role="status" className="ml-2 text-muted">{msg}</span>}
    </span>
  );
}
