"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { latestFetcher } from "@/lib/latest";
import { STATUSES, type InboxRow, type Kind, type Status } from "@/lib/inbox-types";
import { STATUS_LABEL } from "./labels";

type Page = { rows: InboxRow[]; nextCursor?: string };
const dateFmt = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", dateStyle: "short", timeStyle: "short" });

export function InboxList() {
  const [kind, setKind] = useState<Kind>("feedback");
  const [status, setStatus] = useState<Status | "">("OPEN");
  const [rows, setRows] = useState<InboxRow[]>([]);
  const [next, setNext] = useState<string>();
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const load = useRef(latestFetcher()).current;

  const fetchPage = async (k: Kind, st: Status | "", cursor?: string) => {
    const q = new URLSearchParams({ kind: k, ...(st && { status: st }), ...(cursor && { cursor }) });
    try {
      const page = await load<Page>(`/api/inbox?${q}`);
      if (!page) return; // superseded by a newer tab or filter
      setRows((r) => (cursor ? [...r, ...page.rows] : page.rows));
      setNext(page.nextCursor);
      setState("ready");
    } catch {
      setState("error");
    }
  };

  // Tab or filter change: reset the list, then load the first page of the new view.
  const switchTo = (k: Kind, st: Status | "") => {
    setKind(k);
    setStatus(st);
    setState("loading");
    setRows([]);
    setNext(undefined);
    void fetchPage(k, st);
  };

  useEffect(() => {
    void fetchPage("feedback", "OPEN");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div role="tablist" className="flex gap-1">
          {(["feedback", "report"] as const).map((k) => (
            <button key={k} role="tab" aria-selected={kind === k} onClick={() => switchTo(k, status)}
              className={`rounded-md border px-3 py-1.5 text-sm ${kind === k ? "border-blue bg-card font-medium" : "border-line text-muted"}`}>
              {k === "feedback" ? "Retours" : "Signalements"}
            </button>
          ))}
        </div>
        <label className="text-sm">
          <span className="sr-only">Statut</span>
          <select value={status} onChange={(e) => switchTo(kind, e.target.value as Status | "")}
            className="rounded-md border border-line bg-card px-2 py-1.5 text-sm">
            <option value="">Tous les statuts</option>
            {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
          </select>
        </label>
      </div>

      {state === "error" && <p role="alert" className="text-sm text-red">Chargement impossible.</p>}
      {state === "loading" && <p className="text-sm text-muted">Chargement…</p>}
      {state === "ready" && rows.length === 0 && <p className="text-sm text-muted">Rien à traiter.</p>}

      <ul className="divide-y divide-line rounded-lg border border-line bg-card">
        {rows.map((r) => (
          <li key={r.id}>
            <Link href={`/inbox/${kind}/${r.id}`} className="block px-4 py-3 hover:bg-surface-2">
              <p className="flex items-center gap-2 text-xs text-muted">
                <span className="rounded border border-line px-1.5 py-0.5">{STATUS_LABEL[r.status]}</span>
                <span>{r.type}</span>
                <span>{dateFmt.format(new Date(r.created_at))}</span>
                {r.event_title && <span className="truncate">{r.event_title}</span>}
              </p>
              <p className="mt-1 text-sm">{r.excerpt}</p>
            </Link>
          </li>
        ))}
      </ul>

      {next && (
        <button onClick={() => void fetchPage(kind, status, next)} className="rounded-md border border-line px-3 py-1.5 text-sm hover:border-blue">
          Charger la suite
        </button>
      )}
    </div>
  );
}
