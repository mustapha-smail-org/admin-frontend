"use client";

import { useSearchParams } from "next/navigation";
import { Icon } from "@/components/Icon";
import { Empty, LevelMark, PageHead, Tabs } from "@/components/ui";
import { useActions } from "@/components/useActions";
import type { Reading } from "@/lib/check-defs";
import type { AdminSettings } from "@/lib/settings-db";
import { Notifications } from "./Notifications";
import { Rules } from "./Rules";
import { Thresholds } from "./Thresholds";
import { useDoc } from "./useDoc";

export type HistoryRow = { id: string; at: number; text: string; tone: "crit" | "warn" | "ok"; outcome?: string };
const TABS = { thresholds: "Seuils", notifications: "Notifications", rules: "Alertes perso", history: "Historique" } as const;
type Tab = keyof typeof TABS;
const dateFmt = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

function History({ rows }: { rows?: HistoryRow[] }) {
  if (!rows) return <Empty icon="crit" title="L’historique n’a pas répondu" text="Rechargez la page dans un instant." />;
  if (!rows.length) return <Empty icon="bell" title="Aucune alerte pour l’instant" text="Chaque alerte envoyée ou retenue sera listée ici, avec la raison." />;
  return (
    <ul className="list">
      {rows.map((r) => (
        <li key={r.id} className="item">
          <span className="flex-1"><LevelMark level={r.tone}>{r.text}</LevelMark></span>
          <span className="text-end text-[13px] text-muted">{dateFmt.format(r.at)}{r.outcome && <><br />{r.outcome}</>}</span>
        </li>
      ))}
    </ul>
  );
}

export function AlertsScreen({ settings, readings, past, mutedUntil, history }: {
  settings: AdminSettings; readings: Record<string, Reading>; past: Record<string, Reading[]>; mutedUntil: Record<string, string>; history?: HistoryRow[];
}) {
  const params = useSearchParams(), asked = params.get("tab");
  const tab: Tab = asked && Object.hasOwn(TABS, asked) ? (asked as Tab) : "thresholds";
  const checks = useDoc("checks", settings.checks), notif = useDoc("notifications", settings.notif);
  const { testAlert } = useActions();
  const go = (t: Tab) => window.history.replaceState(null, "", t === "thresholds" ? "/alerts" : `/alerts?tab=${t}`);

  return (
    <div className="flex flex-col gap-6">
      <PageHead title="Alertes" text="Décidez ce qui mérite de vous déranger, et quand.">
        {tab !== "thresholds" && <button type="button" className="btn" onClick={() => void testAlert()}><Icon name="send" />Envoyer un test</button>}
      </PageHead>
      {!settings.saved && (
        <div className="notice" role="status"><LevelMark level="warn">Réglages en lecture seule</LevelMark><span className="text-[13px] text-muted">La mise à jour de catalog-service n’est pas encore déployée. Les valeurs par défaut s’appliquent.</span></div>
      )}
      <Tabs label="Alertes" current={tab} onChange={go} tabs={Object.entries(TABS) as [Tab, string][]} />
      {tab === "thresholds" && <Thresholds {...checks} readings={readings} past={past} mutedUntil={mutedUntil} open={params.get("check") ?? undefined} />}
      {tab === "notifications" && <Notifications {...notif} />}
      {tab === "rules" && <Rules {...notif} creating={params.get("new") === "1"} />}
      {tab === "history" && <History rows={history} />}
    </div>
  );
}
