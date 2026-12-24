"use client";

import { useCallback, useEffect, useState } from "react";
import { EventPhoto } from "@/components/EventPhoto";
import { Icon } from "@/components/Icon";
import { Empty, LevelMark } from "@/components/ui";
import type { CatalogRow } from "@/lib/catalog-types";
import type { HomeEvent, HomePreview as Preview } from "@/lib/homepage";
import { rank, when } from "./labels";

function Tile({ e, hero, onOpen }: { e: HomeEvent; hero?: boolean; onOpen: (id: string) => void }) {
  return (
    <button type="button" className={`photo ${hero ? "aspect-[21/10] min-h-[210px]" : "h-[170px]"}`} onClick={() => onOpen(e.id)}>
      <EventPhoto src={e.image} />
      <span className="caption">
        <strong className={`disp line-clamp-2 leading-tight ${hero ? "text-[clamp(20px,3vw,30px)] tracking-tight" : ""}`}>{e.title}</strong>
        <span className="block truncate text-[13px]">{hero ? [e.venue, when(e.startAt)].filter(Boolean).join(", ") : rank(e.rank)}</span>
      </span>
    </button>
  );
}

// What visitors see on the homepage right now, read through the public API.
export function HomePreview({ onOpen, version }: { onOpen: (id: string) => void; version: number }) {
  const [p, setP] = useState<Preview | "error">();
  const [pinned, setPinned] = useState<CatalogRow[]>([]);
  const read = useCallback(() => {
    fetch("/api/catalog/home").then((r) => (r.ok ? r.json() : Promise.reject(new Error()))).then(setP).catch(() => setP("error"));
    fetch("/api/catalog?tab=pinned").then((r) => (r.ok ? r.json() : { rows: [] })).then((x: { rows: CatalogRow[] }) => setPinned(x.rows)).catch(() => {});
  }, []);
  useEffect(read, [read, version]);

  if (!p) return <div role="status" aria-label="Chargement" className="flex flex-col gap-4"><div className="skeleton h-72" /><div className="cards">{["a", "b", "c", "d"].map((k) => <div key={k} className="skeleton h-40" />)}</div></div>;
  if (p === "error") {
    return (
      <Empty icon="crit" title="Le site public ne répond pas" text="Impossible de lire son accueil. Le contrôle « API publique » dit pourquoi.">
        <button type="button" className="btn btn-primary" onClick={() => { setP(undefined); read(); }}><Icon name="refresh" />Réessayer</button>
      </Empty>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <p className="text-muted">Ce que les visiteurs voient en ce moment. Un événement épinglé passe devant, sous 2 min environ.</p>
      {pinned.filter((r) => !r.has_image && r.live && !r.hidden).map((r) => <LevelMark key={r.id} level="warn">« {r.title} » est épinglé sans image : il ne peut pas être à l’affiche.</LevelMark>)}
      {p.hero ? <Tile e={p.hero} hero onOpen={onOpen} /> : <Empty icon="grid" title="Rien à l’affiche" text="L’accueil du site est vide. Vérifiez l’import et la fraîcheur des données." />}
      <div className="cards">{p.selection.map((e) => <Tile key={e.id} e={e} onOpen={onOpen} />)}</div>
    </div>
  );
}
