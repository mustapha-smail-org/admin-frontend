"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useToast } from "@/components/Toast";

export type CheckRow = {
  key: string; label: string; rule?: string; status: "green" | "red" | "unknown"; value: string; detail?: string;
  since?: string; mutedUntil?: string;
};

const LIGHT = { green: "var(--green)", red: "var(--red)", unknown: "#3B5677" } as const;
const HALO = { green: "rgba(63,191,127,.12)", red: "rgba(242,56,74,.18)", unknown: "transparent" } as const;
const SR = { green: "OK", red: "en alerte", unknown: "inconnu" } as const;
const DEST: Record<string, [string, string]> = {
  import: ["/catalog", "Voir le catalogue"], enrichment: ["/catalog?tab=unenriched", "Voir les non enrichis"],
  quota: ["/settings", "Changer le budget"], freshness: ["/catalog", "Voir le catalogue"],
  dataQuality: ["/catalog?tab=problems", "Voir les problèmes"], sitemap: ["/catalog?tab=problems", "Voir les problèmes"],
  publicApi: ["/audience", "Voir l'audience"],
};
const fmt = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export function CheckList({ checks }: { checks: CheckRow[] }) {
  const router = useRouter();
  const toast = useToast();
  // Red checks open by default: the fix is one tap away.
  const [open, setOpen] = useState<string | undefined>(checks.find((c) => c.status === "red")?.key);

  async function mute(c: CheckRow, hours: number | null) {
    const res = await fetch("/api/settings/mute", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ key: c.key, hours }) }).catch(() => undefined);
    if (!res?.ok) return toast("Échec : alerte inchangée");
    const { until } = (await res.json()) as { until: string | null };
    toast(until ? `${c.label} : alerte coupée jusqu'à ${fmt.format(new Date(until))}` : `${c.label} : alerte réactivée`);
    router.refresh();
  }
  async function test() {
    const res = await fetch("/api/settings/test-alert", { method: "POST" }).catch(() => undefined);
    const ok = res?.ok && ((await res.json()) as { ok?: boolean }).ok;
    toast(ok ? "Alerte test envoyée sur Telegram" : "Envoi impossible : vérifiez le bot Telegram");
  }

  return (
    <div className="overflow-hidden rounded-xl border border-line">
      {checks.map((c) => {
        const isOpen = open === c.key;
        const muted = c.mutedUntil && new Date(c.mutedUntil) > new Date();
        const [href, linkLabel] = DEST[c.key] ?? ["/settings?tab=alerts", "Réglages des alertes"];
        return (
          <div key={c.key} className="border-t border-[#10294A] first:border-t-0">
            <button onClick={() => setOpen(isOpen ? undefined : c.key)} aria-expanded={isOpen}
              className="grid min-h-[52px] w-full grid-cols-[12px_minmax(0,1.1fr)_minmax(0,1fr)] items-center gap-3.5 px-4 text-left hover:bg-surface-2 sm:grid-cols-[12px_minmax(0,1.1fr)_minmax(0,1fr)_auto]">
              <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full" style={{ background: LIGHT[c.status], boxShadow: `0 0 0 4px ${HALO[c.status]}` }} />
              <span className="text-fg">{c.label}<span className="sr-only"> ({SR[c.status]})</span></span>
              <span className={`font-semibold ${c.status === "red" ? "text-alert" : "text-ink"}`}>{c.value}</span>
              <span className="hidden text-right text-xs text-muted sm:block">{c.detail}</span>
            </button>
            {isOpen && (
              <div className="flex flex-col gap-2.5 px-4 pb-4 pl-[42px] text-[13px]">
                {c.detail && <p className="text-[#B7C3D3] sm:hidden">{c.detail}</p>}
                {c.rule && <p className="text-[#B7C3D3]">Vert quand : {c.rule}.</p>}
                <p className={muted ? "text-amber" : "text-muted"}>
                  {c.since && `${c.status === "red" ? "Rouge" : c.status === "green" ? "Vert" : "Inconnu"} depuis ${fmt.format(new Date(c.since))}. `}
                  {muted ? `Alerte coupée jusqu'à ${fmt.format(new Date(c.mutedUntil!))}.` : "Alertes Telegram actives."}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {[1, 24, 168].map((h) => <button key={h} onClick={() => void mute(c, h)} className="btn">Couper {h === 168 ? "7 j" : `${h} h`}</button>)}
                  {muted && <button onClick={() => void mute(c, null)} className="btn">Réactiver</button>}
                  <button onClick={() => void test()} className="btn">Envoyer un test</button>
                  <Link href={href} className="btn">{linkLabel}</Link>
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
