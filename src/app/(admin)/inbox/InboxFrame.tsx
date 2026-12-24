"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Icon } from "@/components/Icon";
import { Empty, PageHead, Select, Tabs } from "@/components/ui";
import { STATUSES, TYPE_LABEL, TYPES, type InboxRow, type Kind, type Status } from "@/lib/inbox-types";
import { latestFetcher } from "@/lib/latest";
import { STATUS_LABEL } from "./labels";

// One instance of this screen at a time, so one fetcher: a newer request aborts the older one.
const load = latestFetcher();

type Page = { rows: InboxRow[]; nextCursor?: string };
type Filter = { kind: Kind; status: Status | ""; type: string };
const dateFmt = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
export const INBOX_CHANGED = "inbox:changed";

function List({ pathname }: { pathname: string }) {
  const [f, setF] = useState<Filter>({ kind: pathname.startsWith("/inbox/feedback") ? "feedback" : "report", status: "OPEN", type: "" });
  const [rows, setRows] = useState<InboxRow[]>([]);
  const [next, setNext] = useState<string>();
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");

  const fetchPage = useCallback(async (cursor?: string) => {
    const q = new URLSearchParams({ kind: f.kind, ...(f.status && { status: f.status }), ...(f.type && { type: f.type }), ...(cursor && { cursor }) });
    try {
      const page = await load<Page>(`/api/inbox?${q}`);
      if (!page) return; // superseded by a newer tab or filter
      setRows((r) => (cursor ? [...r, ...page.rows] : page.rows));
      setNext(page.nextCursor);
      setState("ready");
    } catch {
      setState("error");
    }
  }, [f]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- fetchPage sets state after its await, never synchronously
  useEffect(() => { void fetchPage(); }, [fetchPage]);
  // A status saved in the open message refreshes the list.
  useEffect(() => {
    const onChange = () => void fetchPage();
    window.addEventListener(INBOX_CHANGED, onChange);
    return () => window.removeEventListener(INBOX_CHANGED, onChange);
  }, [fetchPage]);

  const change = (patch: Partial<Filter>) => { setF({ ...f, ...patch }); setState("loading"); setRows([]); setNext(undefined); };
  return (
    <div className="flex flex-col gap-3">
      <Tabs label="Type de message" current={f.kind} onChange={(kind) => kind !== f.kind && change({ kind, type: "" })} tabs={[["report", "Signalements"], ["feedback", "Avis"]]} />
      <div className="flex gap-2">
        <Select hideLabel label="Statut" value={f.status} onChange={(status) => change({ status })} options={[["", "Tous les statuts"], ...STATUSES.map((s) => [s, STATUS_LABEL[s]] as const)]} />
        <Select hideLabel label="Type" value={f.type} onChange={(type) => change({ type })} options={[["", "Tous les types"], ...TYPES[f.kind].map((t) => [t, TYPE_LABEL[t]] as const)]} />
      </div>
      {state === "loading" && <div role="status" aria-label="Chargement" className="flex flex-col gap-2">{["a", "b", "c", "d"].map((k) => <div key={k} className="skeleton h-20" />)}</div>}
      {state === "error" && (
        <Empty icon="crit" title="Les messages n’ont pas pu se charger" text="La base de données n’a pas répondu. Rien n’est perdu.">
          <button type="button" className="btn btn-primary" onClick={() => { setState("loading"); void fetchPage(); }}><Icon name="refresh" />Réessayer</button>
        </Empty>
      )}
      {state === "ready" && !rows.length && (
        <Empty icon="check" title="Rien à traiter ici" text="Changez de statut pour revoir les anciens messages.">
          {(f.status || f.type) && <button type="button" className="btn" onClick={() => change({ status: "", type: "" })}>Voir tous les statuts</button>}
        </Empty>
      )}
      {rows.length > 0 && (
        <ul className="list">
          {rows.map((r) => {
            const href = `/inbox/${f.kind}/${r.id}`, on = pathname === href;
            return (
              <li key={r.id}>
                <Link href={href} aria-current={on ? "page" : undefined} className={`item item-link block ${on ? "bg-up" : ""}`}>
                  <span className="flex justify-between gap-2 text-[13px] text-muted"><span>{TYPE_LABEL[r.type] ?? r.type}{r.status !== "OPEN" && `, ${STATUS_LABEL[r.status].toLowerCase()}`}</span><span>{dateFmt.format(new Date(r.created_at))}</span></span>
                  <strong className="block truncate font-medium">{r.event_title ?? (f.kind === "report" ? "Événement supprimé" : "Avis d’un visiteur")}</strong>
                  <span className="line-clamp-2 text-[13px] text-muted">{r.excerpt}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {next && <button type="button" className="btn self-start" onClick={() => void fetchPage(next)}>Afficher les 50 suivants</button>}
    </div>
  );
}

// List and message side by side; under 961 px, one at a time.
export function InboxFrame({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "/inbox", open = pathname !== "/inbox";
  return (
    <div className="flex flex-col gap-6">
      <div className={open ? "hidden lg:block" : ""}><PageHead title="Messages" text="Signalements et avis des visiteurs." /></div>
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <div className={open ? "hidden lg:block" : ""}><List pathname={pathname} /></div>
        <div className={open ? "" : "hidden lg:block"}>{children}</div>
      </div>
    </div>
  );
}
