"use client";

import { useCallback, useEffect, useState } from "react";
import { Icon, type IconName } from "@/components/Icon";
import { Empty, Section, Select } from "@/components/ui";
import type { Activity } from "@/lib/activity";
import { latestFetcher } from "@/lib/latest";

const load = latestFetcher();
type Row = Omit<Activity, "at"> & { id: string; actor: string; at: string };
type Page = { rows: Row[]; nextCursor?: string };
const ACTIONS = [
  ["", "Tout le journal"], ["set_event_hidden", "Événements masqués"], ["set_event_pin", "Épingles"], ["request_reenrich", "Relectures Gemini"], ["set_report_status", "Signalements"],
  ["set_feedback_status", "Avis"], ["set_runtime_config", "Réglages"], ["set_alert_state", "Alertes"], ["mute_alert", "Alertes coupées"],
] as const;
const ICON: Record<Activity["tone"], IconName> = { good: "check", bad: "crit", info: "list", you: "cog" };
const dateFmt = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", dateStyle: "short", timeStyle: "short" });
const who = (actor: string) => (actor === "checker" ? "contrôle automatique" : actor);

export function Journal() {
  const [action, setAction] = useState<string>("");
  const [rows, setRows] = useState<Row[]>([]);
  const [next, setNext] = useState<string>();
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");

  const fetchPage = useCallback(async (cursor?: string) => {
    try {
      const page = await load<Page>(`/api/settings/journal?${new URLSearchParams({ ...(action && { action }), ...(cursor && { cursor }) })}`);
      if (!page) return;
      setRows((r) => (cursor ? [...r, ...page.rows] : page.rows));
      setNext(page.nextCursor);
      setState("ready");
    } catch {
      setState("error");
    }
  }, [action]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- fetchPage sets state after its await, never synchronously
  useEffect(() => { void fetchPage(); }, [fetchPage]);

  return (
    <div id="journal" className="scroll-mt-20">
      <Section id="journal" title="Journal">
        <div className="max-w-[280px]"><Select hideLabel label="Filtrer le journal" value={action} options={ACTIONS} onChange={(a) => { setAction(a); setState("loading"); setRows([]); setNext(undefined); }} /></div>
        {state === "loading" && <div role="status" aria-label="Chargement" className="skeleton h-60" />}
        {state === "error" && <Empty icon="crit" title="Le journal n’a pas pu se charger" text="La base de données n’a pas répondu."><button type="button" className="btn btn-primary" onClick={() => { setState("loading"); void fetchPage(); }}><Icon name="refresh" />Réessayer</button></Empty>}
        {state === "ready" && !rows.length && <Empty icon="list" title="Rien dans ce filtre" text="Chaque action de la régie est inscrite ici." />}
        {rows.length > 0 && (
          <ul className="list">
            {rows.map((r) => (
              <li key={r.id} className="item items-start"><Icon name={ICON[r.tone]} className={`mt-0.5 ${r.tone === "bad" ? "text-crit" : "text-muted"}`} /><span className="flex-1 break-words">{r.text}<br /><span className="text-[13px] text-muted">{dateFmt.format(new Date(r.at))}, {who(r.actor)}</span></span></li>
            ))}
          </ul>
        )}
        {next && <button type="button" className="btn self-start" onClick={() => void fetchPage(next)}>Afficher la suite</button>}
      </Section>
    </div>
  );
}
