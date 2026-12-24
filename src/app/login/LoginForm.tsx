"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Logo } from "@/components/Icon";

const MESSAGES: Record<number, string> = {
  401: "Mot de passe ou code incorrect.",
  429: "Trop de tentatives. Réessayez dans 15 minutes.",
};

export function LoginForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: form.get("password"), totp: form.get("totp") }),
      });
      if (res.ok) {
        router.replace("/");
        return;
      }
      setError(MESSAGES[res.status] ?? "Connexion indisponible.");
    } catch {
      setError("Connexion indisponible.");
    } finally {
      setBusy(false);
    }
  }

  return (
    // post: if it is sent before the script is ready, the password must not end up in the URL.
    <form method="post" onSubmit={onSubmit} className="flex w-full max-w-[360px] flex-col gap-4">
      <div className="flex items-center gap-2.5"><Logo /><span className="disp font-semibold">Paname Spot</span></div>
      <h1>Ouvrir la régie</h1>
      <label className="lbl">Mot de passe<input name="password" type="password" autoComplete="current-password" required maxLength={256} className="fld" /></label>
      <label className="lbl">Code à 6 chiffres, dans votre application d’authentification
        <input name="totp" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} required className="fld tracking-[.3em]" />
      </label>
      <p role="alert" className="text-[13px] text-crit empty:hidden">{error}</p>
      <button type="submit" disabled={busy} className="btn btn-primary">{busy ? "Vérification…" : "Se connecter"}</button>
      <p className="text-[13px] text-muted">5 essais, puis 15 minutes d’attente.</p>
    </form>
  );
}
