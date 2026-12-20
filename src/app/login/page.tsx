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
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-6 px-6">
      <div>
        <p className="eyebrow mb-2">Paname Spot · Admin</p>
        <h1 className="text-2xl font-semibold">Connexion</h1>
      </div>
      <form onSubmit={onSubmit} className="flex flex-col gap-3 rounded-xl border border-line bg-card p-5">
        <label htmlFor="password" className="text-sm text-muted">Mot de passe</label>
        <input id="password" name="password" type="password" autoComplete="current-password" required maxLength={256}
          className="rounded-md border border-line bg-surface px-3 py-2" />
        <label htmlFor="totp" className="text-sm text-muted">Code à 6 chiffres</label>
        <input id="totp" name="totp" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} required
          className="rounded-md border border-line bg-surface px-3 py-2 tracking-widest" />
        <p role="alert" className="min-h-5 text-sm text-red">{error}</p>
        <button type="submit" disabled={busy} className="rounded-md bg-navy px-3 py-2 font-medium text-on-navy disabled:opacity-40">
          {busy ? "…" : "Se connecter"}
        </button>
      </form>
    </main>
  );
}
