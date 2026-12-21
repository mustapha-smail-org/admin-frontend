"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { latestFetcher } from "@/lib/latest";
import { categoryOf, isEventId, isTab, problemReasons, TABS, type CatalogCounts, type CatalogRow, type Tab } from "@/lib/catalog-types";
import { HomePreview } from "./HomePreview";
import { Inspector } from "./Inspector";

// One instance of this screen at a time, so one fetcher: a newer request aborts the older one.
const load = latestFetcher();

type Page = { rows: CatalogRow[]; nextCursor?: string; counts?: CatalogCounts };
type View = Tab | "home";
const TAB_LABEL: Record<View, string> = { problems: "Problèmes", unenriched: "Non enrichis", pinned: "Épinglés", hidden: "Masqués", all: "Tous", home: "Accueil du site" };
const EMPTY: Record<Tab, string> = {
  problems: "Aucun problème. Le catalogue est propre.", unenriched: "Tout est enrichi.", pinned: "Aucun événement épinglé. Épinglez-en un depuis sa fiche.",
  hidden: "Aucun événement masqué.", all: "Aucun événement.",
};
const dateFmt = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const when = (d: string | null) => (d ? dateFmt.format(new Date(d)) : "date inconnue");
const pinnedNow = (r: CatalogRow) => !!r.pinned_until && new Date(r.pinned_until) > new Date();

function Badges({ r }: { r: CatalogRow }) {
  const first = problemReasons(r).filter((p) => !p.text.startsWith("Masqué"))[0];
  return (
    <span className="flex flex-wrap gap-1.5 text-xs">
      {r.hidden && <span className="rounded bg-[#3A1822] px-1.5 py-0.5 text-alert">masqué</span>}
      {pinnedNow(r) && <span className="rounded bg-[#102F57] px-1.5 py-0.5 text-[#8FB8F5]">épinglé</span>}
      {first && <span className={first.bad ? "text-alert" : "text-amber"}>{first.text}</span>}
    </span>
  );
}

export function CatalogList() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const initialTab = params.get("tab");
  const [tab, setTab] = useState<View>(isTab(initialTab) || initialTab === "home" ? initialTab : "problems");
  const [layout, setLayout] = useState<"grid" | "list">("grid");
  const [search, setSearch] = useState("");
  const [rows, setRows] = useState<CatalogRow[]>([]);
  const [next, setNext] = useState<string>();
  const [counts, setCounts] = useState<CatalogCounts>();
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const eventParam = params.get("event");
  const open = isEventId(eventParam) ? eventParam : undefined;

  const fetchPage = useCallback(async (t: Tab, q: string, cursor?: string) => {
    const p = new URLSearchParams({ tab: t, ...(q.trim().length >= 2 && { q: q.trim() }), ...(cursor && { cursor }) });
    try {
      const page = await load<Page>(`/api/catalog?${p}`);
      if (!page) return; // superseded
      setRows((r) => (cursor ? [...r, ...page.rows] : page.rows));
      setNext(page.nextCursor);
      if (page.counts) setCounts(page.counts);
      setState("ready");
    } catch {
      setState("error");
    }
  }, []);

  // The URL holds the tab and the open event, so the palette and links can land here.
  const go = useCallback((t: View, event?: string) => {
    const p = new URLSearchParams({ ...(t !== "problems" && { tab: t }), ...(event && { event }) });
    router.replace(p.size ? `${pathname}?${p}` : pathname, { scroll: false });
  }, [router, pathname]);

  const reset = (t: View, q: string) => {
    setTab(t); setSearch(q);
    if (t === "home") return go(t, open);
    setState("loading"); setRows([]); setNext(undefined);
    void fetchPage(t, q);
    go(t, open);
  };

  useEffect(() => {
    // First page on mount only; fetchPage sets state after its await, never synchronously.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void fetchPage(tab === "home" ? "problems" : tab, "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const refresh = () => tab !== "home" && void fetchPage(tab, search);
  const openEvent = (id: string) => go(tab, id);

  return (
    <div className="flex items-start gap-6">
      <div className={`min-w-0 flex-1 flex-col gap-4 ${open ? "hidden md:flex" : "flex"}`}>
        <div role="tablist" aria-label="Filtres du catalogue" className="-mx-4 flex gap-1 overflow-x-auto [scrollbar-width:none] border-b border-line px-4 md:mx-0 md:px-0">
          {([...TABS, "home"] as View[]).map((t) => (
            <button key={t} role="tab" aria-selected={tab === t} onClick={() => reset(t, search)}
              className={`min-h-11 shrink-0 border-b-2 px-3 text-sm ${tab === t ? "border-ink text-ink" : "border-transparent text-muted hover:text-ink"}`}>
              {TAB_LABEL[t]}{counts && t !== "home" ? <span className="ml-1.5 text-xs text-muted">{counts[t]}</span> : null}
            </button>
          ))}
        </div>

        {tab === "home" ? <HomePreview onOpen={openEvent} /> : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <label className="min-w-0 flex-1">
                <span className="sr-only">Rechercher un événement</span>
                <input type="search" value={search} placeholder="Titre ou lieu, 2 lettres minimum" onChange={(e) => reset(tab, e.target.value)} className="fld w-full max-w-md" />
              </label>
              <div role="group" aria-label="Affichage" className="flex overflow-hidden rounded-lg border border-line-strong">
                {(["grid", "list"] as const).map((l) => (
                  <button key={l} aria-pressed={layout === l} onClick={() => setLayout(l)} className={`min-h-10 px-3 text-sm ${layout === l ? "bg-[#163459] text-ink" : "text-muted"}`}>
                    {l === "grid" ? "Grille" : "Liste"}
                  </button>
                ))}
              </div>
            </div>

            {state === "error" && <p role="alert" className="text-alert">Chargement impossible. Vérifiez le contrôle « Base de données » dans la vue d&apos;ensemble.</p>}
            {state === "loading" && <p className="text-muted">Chargement…</p>}
            {state === "ready" && rows.length === 0 && <p className="text-muted">{search.trim().length >= 2 ? `Rien pour « ${search.trim()} ».` : EMPTY[tab]}</p>}

            {layout === "grid" ? (
              <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0 sm:grid-cols-2 xl:grid-cols-3">
                {rows.map((r) => {
                  const cat = categoryOf(r.norm_categories);
                  return (
                    <li key={r.id}>
                      <button onClick={() => openEvent(r.id)} aria-current={open === r.id ? "true" : undefined}
                        className={`flex h-full w-full flex-col overflow-hidden rounded-xl border text-left hover:border-blue ${open === r.id ? "border-blue" : "border-line"} ${r.hidden ? "opacity-60" : ""}`}>
                        <span className="flex h-20 items-end px-3 pb-2 text-xs text-[#C9D2DE]" style={{ background: `linear-gradient(160deg, ${cat.color}, #06162B)` }}>{cat.label}</span>
                        <span className="flex flex-1 flex-col gap-1 bg-card p-3">
                          <span className="line-clamp-2 font-medium text-ink">{r.title}</span>
                          <span className="truncate text-xs text-muted">{r.venue_name ?? "Lieu inconnu"}, {when(r.start_date)}</span>
                          <Badges r={r} />
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <ul className="m-0 list-none overflow-hidden rounded-xl border border-line p-0">
                {rows.map((r) => (
                  <li key={r.id} className="border-t border-[#10294A] first:border-t-0">
                    <button onClick={() => openEvent(r.id)} aria-current={open === r.id ? "true" : undefined}
                      className={`flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left hover:bg-surface-2 ${open === r.id ? "bg-surface-2" : ""}`}>
                      <span aria-hidden="true" className="h-8 w-1.5 shrink-0 rounded-full" style={{ background: categoryOf(r.norm_categories).color }} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-ink">{r.title}</span>
                        <span className="block truncate text-xs text-muted">{r.venue_name ?? "Lieu inconnu"}, {when(r.start_date)}</span>
                      </span>
                      <span className="hidden max-w-[40%] sm:block"><Badges r={r} /></span>
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {next && <button onClick={() => void fetchPage(tab, search, next)} className="btn self-start">Afficher les 50 suivants</button>}
          </>
        )}
      </div>
      {open && <Inspector key={open} id={open} onClose={() => go(tab)} onChanged={refresh} />}
    </div>
  );
}
