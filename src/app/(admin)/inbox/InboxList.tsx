"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { latestFetcher } from "@/lib/latest";
import { STATUSES, TYPE_LABEL, TYPES, type InboxRow, type Kind, type Status } from "@/lib/inbox-types";
import { STATUS_LABEL } from "./labels";

// One instance of this screen at a time, so one fetcher: a newer request aborts the older one.
const load = latestFetcher();

type Page = { rows: InboxRow[]; nextCursor?: string };
type Filter = { kind: Kind; status: Status | ""; type: string };
const dateFmt = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const KIND_LABEL: Record<Kind, string> = { report: "Signalements", feedback: "Avis" };
export const INBOX_CHANGED = "inbox:changed";

export function InboxList() {
  const pathname = usePathname() ?? "/inbox";
  const [f, setF] = useState<Filter>({ kind: "report", status: "OPEN", type: "" });
  const [rows, setRows] = useState<InboxRow[]>([]);
  const [next, setNext] = useState<string>();
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");

  const fetchPage = useCallback(async ({ kind, status, type }: Filter, cursor?: string) => {
    const q = new URLSearchParams({ kind, ...(status && { status }), ...(type && { type }), ...(cursor && { cursor }) });
    try {
      const page = await load<Page>(`/api/inbox?${q}`);
      if (!page) return; // superseded by a newer tab or filter
      setRows((r) => (cursor ? [...r, ...page.rows] : page.rows));
      setNext(page.nextCursor);
      setState("ready");
    } catch {
      setState("error");
    }
  }, []);

  const switchTo = (nf: Filter) => {
    setF(nf); setState("loading"); setRows([]); setNext(undefined);
    void fetchPage(nf);
  };

  useEffect(() => {
    // First page on mount only; fetchPage sets state after its await, never synchronously.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void fetchPage(f);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // A status saved in the open message refreshes the list.
  useEffect(() => {
    const onChange = () => void fetchPage(f);
    window.addEventListener(INBOX_CHANGED, onChange);
    return () => window.removeEventListener(INBOX_CHANGED, onChange);
  }, [f, fetchPage]);

  const detailOpen = pathname !== "/inbox";
  return (
    <div className={`w-full flex-col gap-3 md:flex md:w-[380px] md:shrink-0 ${detailOpen ? "hidden" : "flex"}`}>
      <div role="tablist" aria-label="Type de message" className="flex border-b border-line">
        {(["report", "feedback"] as const).map((k) => (
          <button key={k} role="tab" aria-selected={f.kind === k} onClick={() => switchTo({ ...f, kind: k, type: "" })}
            className={`min-h-11 flex-1 border-b-2 text-sm md:flex-none md:px-3 ${f.kind === k ? "border-ink text-ink" : "border-transparent text-muted hover:text-ink"}`}>
            {KIND_LABEL[k]}
          </button>
        ))}
      </div>
      <div className="flex gap-2">
        <label className="min-w-0 flex-1">
          <span className="sr-only">Statut</span>
          <select value={f.status} onChange={(e) => switchTo({ ...f, status: e.target.value as Status | "" })} className="fld w-full">
            <option value="">Tous les statuts</option>
            {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
          </select>
        </label>
        <label className="min-w-0 flex-1">
          <span className="sr-only">Type</span>
          <select value={f.type} onChange={(e) => switchTo({ ...f, type: e.target.value })} className="fld w-full">
            <option value="">Tous les types</option>
            {TYPES[f.kind].map((t) => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}
          </select>
        </label>
      </div>

      {state === "error" && <p role="alert" className="text-alert">Chargement impossible. Vérifiez le contrôle « Base de données ».</p>}
      {state === "loading" && <p className="text-muted">Chargement…</p>}
      {state === "ready" && rows.length === 0 && <p className="text-muted">Rien à traiter ici.</p>}

      <ul className="m-0 list-none overflow-hidden rounded-xl border border-line p-0 empty:hidden">
        {rows.map((r) => {
          const href = `/inbox/${f.kind}/${r.id}`;
          const on = pathname === href;
          return (
            <li key={r.id} className="border-t border-[#10294A] first:border-t-0">
              <Link href={href} aria-current={on ? "page" : undefined} className={`block px-4 py-3 hover:bg-surface-2 ${on ? "bg-surface-2" : ""}`}>
                <span className="flex items-center gap-2 text-xs text-muted">
                  <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${r.status === "OPEN" ? "bg-blue" : "bg-[#3B5677]"}`} />
                  <span>{TYPE_LABEL[r.type] ?? r.type}</span>
                  <span className="ml-auto">{dateFmt.format(new Date(r.created_at))}</span>
                </span>
                {r.event_title && <span className="mt-1 block truncate font-medium text-ink">{r.event_title}</span>}
                <span className="mt-0.5 line-clamp-2 text-sm text-[#C9D2DE]">{r.excerpt}</span>
                <span className="sr-only">, {STATUS_LABEL[r.status]}</span>
              </Link>
            </li>
          );
        })}
      </ul>

      {next && <button onClick={() => void fetchPage(f, next)} className="btn self-start">Afficher les 50 suivants</button>}
    </div>
  );
}
