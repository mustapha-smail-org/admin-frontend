"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

const MESSAGES: Record<number, string> = {
  401: "Mot de passe ou code incorrect.",
  429: "Trop de tentatives. Réessayez dans 15 minutes.",
};

export default function LoginPage() {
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
    <main className="grid min-h-screen place-items-center bg-[radial-gradient(ellipse_at_top,#0E2746,#06162B_60%)] px-6">
      <div className="flex w-full max-w-sm flex-col gap-6">
        <div className="flex flex-col gap-2">
          <svg width="28" height="28" viewBox="0 0 24 24" aria-hidden="true">
            <path fill="var(--red)" d="M12 2c-3.9 0-7 3.1-7 7 0 5 7 13 7 13s7-8 7-13c0-3.9-3.1-7-7-7Zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5Z" />
          </svg>
          <h1 className="m-0 text-[32px] font-semibold leading-none">Paname Spot</h1>
          <p className="m-0 text-muted">La régie du site. Accès réservé.</p>
        </div>
        <form onSubmit={onSubmit} className="flex flex-col gap-3 rounded-xl border border-line bg-card p-5">
          <label htmlFor="password" className="text-sm">Mot de passe</label>
          <input id="password" name="password" type="password" autoComplete="current-password" required maxLength={256} className="fld" />
          <label htmlFor="totp" className="text-sm">Code à 6 chiffres <span className="text-muted">(application d&apos;authentification)</span></label>
          <input id="totp" name="totp" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} required className="fld tracking-[0.3em]" />
          <p role="alert" className="m-0 min-h-5 text-sm text-alert">{error}</p>
          <button type="submit" disabled={busy} className="btn btn-primary">{busy ? "Vérification…" : "Se connecter"}</button>
        </form>
        <p className="m-0 text-xs text-muted">5 essais, puis 15 minutes d&apos;attente. Chaque connexion est signalée sur Telegram.</p>
      </div>
    </main>
  );
}
