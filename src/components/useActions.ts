"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { isFailure, post } from "@/lib/client-api";
import { useToast } from "./Toast";

const until = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

// Actions offered in several places; each one says how it went.
export function useActions() {
  const router = useRouter();
  const toast = useToast();
  const [checking, setChecking] = useState(false);

  async function runChecks() {
    setChecking(true);
    const r = await post<{ count: number }>("/api/checks/run");
    setChecking(false);
    if (isFailure(r)) return toast(`Contrôles non relancés : ${r.failed}`, { bad: true });
    toast(`${r.count} contrôles relancés`);
    router.refresh();
  }

  async function testAlert() {
    const r = await post<{ ok: boolean }>("/api/settings/test-alert");
    if (isFailure(r) || !r.ok) return toast("Envoi impossible : vérifiez Telegram dans Connexions", { bad: true });
    toast("Alerte test envoyée sur Telegram");
  }

  async function mute(key: string, label: string, hours: number | null) {
    const r = await post<{ until: string | null }>("/api/settings/mute", { key, hours });
    if (isFailure(r)) return toast(`Alerte inchangée : ${r.failed}`, { bad: true });
    router.refresh();
    if (r.until) toast(`${label} : coupé jusqu’à ${until.format(new Date(r.until))}`, { undo: () => void mute(key, label, null) });
    else toast(`${label} : alerte réactivée`);
  }

  async function logout() {
    const r = await post("/api/logout");
    if (isFailure(r)) return toast(`Toujours connecté : ${r.failed}`, { bad: true });
    router.replace("/login");
  }

  return { checking, runChecks, testAlert, mute, logout };
}
