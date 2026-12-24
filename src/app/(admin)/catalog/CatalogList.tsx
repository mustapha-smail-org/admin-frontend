"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Dialog } from "@/components/Dialog";
import { EventPhoto } from "@/components/EventPhoto";
import { Icon } from "@/components/Icon";
import { Empty, IconButton, Tabs } from "@/components/ui";
import { useEventActions } from "@/components/useEventActions";
import { useStored } from "@/components/useStored";
import { isEventId, isTab, type CatalogCounts, type CatalogRow, type Tab } from "@/lib/catalog-types";
import { latestFetcher } from "@/lib/latest";
import { HomePreview } from "./HomePreview";
import { Inspector, type Form } from "./Inspector";
import { EventState, pinnedNow, when } from "./labels";

// One instance of this screen at a time, so one fetcher: a newer request aborts the older one.
const load = latestFetcher();

type Page = { rows: CatalogRow[]; nextCursor?: string; counts?: CatalogCounts };
type View = Tab | "home";
const LABEL: [View, string][] = [["problems", "À corriger"], ["all", "Tous"], ["pinned", "Épinglés"], ["hidden", "Masqués"], ["unenriched", "Non enrichis"], ["home", "Accueil du site"]];
const EMPTY: Record<Tab, [string, string]> = {
  problems: ["Rien à corriger", "Toutes les fiches en ligne ont une image, un lieu et des horaires valides."],
  unenriched: ["Tout est enrichi", "Gemini a lu tous les événements en ligne."],
  pinned: ["Aucun événement épinglé", "Épinglez-en un depuis sa fiche pour le faire passer devant sur le site."],
  hidden: ["Aucun événement masqué", "Un événement masqué disparaît du site et se retrouve ici."],
  all: ["Aucun événement", "Le prochain import de paris.fr remplira le catalogue."],
};
const nf = new Intl.NumberFormat("fr-FR");

export function CatalogList() {
  const pathname = usePathname(), params = useSearchParams();
  const tabParam = params.get("tab"), eventParam = params.get("event");
  const tab: View = isTab(tabParam) || tabParam === "home" ? tabParam : "problems";
  const open = isEventId(eventParam) ? eventParam : undefined;

  const [layout, setLayout] = useStored("catalog-view", "grid");
  const [search, setSearch] = useState("");
  const [rows, setRows] = useState<CatalogRow[]>([]);
  const [next, setNext] = useState<string>();
  const [counts, setCounts] = useState<CatalogCounts>();
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [menu, setMenu] = useState<CatalogRow>();
  const [form, setForm] = useState<Form>();
  const [version, setVersion] = useState(0);
  const q = search.trim().length >= 2 ? search.trim() : "";

  const fetchPage = useCallback(async (cursor?: string) => {
    const p = new URLSearchParams({ tab: tab === "home" ? "problems" : tab, ...(q && { q }), ...(cursor && { cursor }) });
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
  }, [tab, q]);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- fetchPage sets state after its await, never synchronously
  useEffect(() => { void fetchPage(); }, [fetchPage]);

  // The URL holds the tab and the open event, so links and the palette can land here.
  // History API: nothing on the server depends on them, so no server round trip.
  const go = (t: View, event?: string, f?: Form) => {
    setForm(f);
    const p = new URLSearchParams({ ...(t !== "problems" && { tab: t }), ...(event && { event }) });
    window.history.replaceState(null, "", p.size ? `${pathname}?${p}` : pathname);
  };
  const reload = (t: View) => { if (t !== tab) { setState("loading"); setRows([]); setNext(undefined); } go(t); };
  const changed = () => { setVersion((v) => v + 1); void fetchPage(); };
  const { run } = useEventActions(changed);

  const act = (f: () => void) => () => { setMenu(undefined); f(); };

  return (
    <>
      <Tabs label="Filtre" current={tab} onChange={reload}
        tabs={LABEL.map(([k, text]) => [k, <>{text}{counts && k !== "home" && <span className="ms-1.5 text-[13px] text-muted">{nf.format(counts[k])}</span>}</>])} />
      <div className={open ? "grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]" : ""}>
        {tab === "home" ? <HomePreview onOpen={(id) => go("home", id)} version={version} /> : (
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-2">
              <input type="search" className="fld max-w-[420px] flex-1" placeholder="Titre ou lieu, 2 lettres au moins" aria-label="Chercher un événement" value={search} onChange={(e) => setSearch(e.target.value)} />
              <span className="hidden flex-1 sm:block" />
              <IconButton icon="grid" label="Vue en grille" aria-pressed={layout === "grid"} onClick={() => setLayout("grid")} />
              <IconButton icon="list" label="Vue en liste" aria-pressed={layout === "list"} onClick={() => setLayout("list")} />
            </div>

            {state === "loading" && <div role="status" aria-label="Chargement" className="cards">{["a", "b", "c", "d", "e", "f", "g", "h"].map((k) => <div key={k} className="skeleton h-56" />)}</div>}
            {state === "error" && (
              <Empty icon="crit" title="Le catalogue n’a pas pu se charger" text="La base de données n’a pas répondu. Rien n’est perdu, le site public n’est pas touché.">
                <button type="button" className="btn btn-primary" onClick={() => { setState("loading"); void fetchPage(); }}><Icon name="refresh" />Réessayer</button>
              </Empty>
            )}
            {state === "ready" && !rows.length && (q
              ? <Empty icon="search" title={`Rien pour « ${q} »`} text="Vérifiez l’orthographe, ou cherchez dans tout le catalogue.">{tab !== "all" && <button type="button" className="btn" onClick={() => reload("all")}>Chercher partout</button>}</Empty>
              : <Empty icon="check" title={EMPTY[tab][0]} text={EMPTY[tab][1]}>{tab !== "all" && <button type="button" className="btn" onClick={() => reload("all")}>Voir tous les événements</button>}</Empty>)}

            {state === "ready" && rows.length > 0 && (layout === "list" ? (
              <ul className="list">
                {rows.map((r) => (
                  <li key={r.id} className={`flex items-center pe-2 ${r.id === open ? "bg-up" : ""}`}>
                    <button type="button" className="item item-link" onClick={() => go(tab, r.id)}>
                      <span className="flex-1"><span className="block truncate">{r.title}</span><span className="block truncate text-[13px] text-muted">{r.venue_name ?? "Lieu inconnu"}, {when(r.start_date)}</span><EventState r={r} /></span>
                    </button>
                    <IconButton icon="more" label={`Actions pour ${r.title}`} className="btn-quiet" aria-haspopup="dialog" onClick={() => setMenu(r)} />
                  </li>
                ))}
              </ul>
            ) : (
              <ul className="cards">
                {rows.map((r) => (
                  <li key={r.id} className="event" data-open={r.id === open}>
                    <button type="button" className="block w-full" onClick={() => go(tab, r.id)}>
                      <span className={`photo ${r.hidden ? "opacity-50" : ""}`}><EventPhoto src={r.image_url} /></span>
                      <span className="block p-3"><strong className="line-clamp-2 leading-snug font-semibold">{r.title}</strong><span className="mb-1.5 mt-0.5 block truncate text-[13px] text-muted">{when(r.start_date)}</span><EventState r={r} /></span>
                    </button>
                    <IconButton icon="more" label={`Actions pour ${r.title}`} className="absolute end-2 top-2" aria-haspopup="dialog" onClick={() => setMenu(r)} />
                  </li>
                ))}
              </ul>
            ))}
            {state === "ready" && next && <button type="button" className="btn self-start" onClick={() => void fetchPage(next)}>Afficher les 50 suivants</button>}
          </div>
        )}
        {open && <Inspector key={`${open}:${form ?? ""}`} id={open} initialForm={form} version={version} onClose={() => go(tab)} onChanged={changed} />}
      </div>
      {menu && (
        <Dialog title={menu.title} onClose={() => setMenu(undefined)}>
          <button type="button" className="menu-item" onClick={act(() => go(tab, menu.id))}><Icon name="eye" />Ouvrir la fiche</button>
          {menu.hidden
            ? <button type="button" className="menu-item" onClick={act(() => void run(menu.id, "unhide", undefined, ["hide", { note: menu.override_note || "Remasqué" }]))}><Icon name="eye" />Remettre en ligne</button>
            : <button type="button" className="menu-item" onClick={act(() => go(tab, menu.id, "hide"))}><Icon name="eyeoff" />Masquer…</button>}
          {pinnedNow(menu)
            ? <button type="button" className="menu-item" onClick={act(() => void run(menu.id, "unpin", undefined, ["pin", { until: menu.pinned_until! }]))}><Icon name="pin" />Désépingler</button>
            : <button type="button" className="menu-item" onClick={act(() => go(tab, menu.id, "pin"))}><Icon name="pin" />Épingler…</button>}
          <button type="button" className="menu-item" onClick={act(() => void run(menu.id, "reenrich"))}><Icon name="spark" />Relancer la lecture par Gemini</button>
        </Dialog>
      )}
    </>
  );
}
