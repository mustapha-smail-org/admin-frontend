"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Dialog } from "@/components/Dialog";
import { Section } from "@/components/ui";
import { isFailure, post } from "@/lib/client-api";

export function Sessions() {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  async function revoke() {
    setBusy(true);
    const r = await post("/api/sessions/revoke");
    setBusy(false);
    if (isFailure(r)) return setError(`Personne n’a été déconnecté : ${r.failed}.`);
    router.replace("/login");
  }
  return (
    <Section id="sessions" title="Sessions">
      <div className="list">
        <div className="item flex-wrap">
          <div className="flex-[1_1_220px]">Déconnecter tous les appareils<p className="text-[13px] text-muted">Vous devrez vous reconnecter partout, ici compris.</p></div>
          <button type="button" className="btn btn-danger" onClick={() => { setError(undefined); setAsking(true); }}>Tout déconnecter</button>
        </div>
      </div>
      {asking && (
        <Dialog title="Tout déconnecter ?" onClose={() => setAsking(false)}>
          <div className="flex flex-col gap-4">
            <p>Tous les appareils devront se reconnecter avec mot de passe et code, dans la minute. Cette action ne s’annule pas.</p>
            <p role="alert" className="text-[13px] text-crit empty:hidden">{error}</p>
            <div className="stretch flex gap-2"><button type="button" className="btn" onClick={() => setAsking(false)}>Garder les sessions</button><button type="button" className="btn btn-danger" disabled={busy} onClick={() => void revoke()}>Tout déconnecter</button></div>
          </div>
        </Dialog>
      )}
    </Section>
  );
}
