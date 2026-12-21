"use client";

import { useEffect, useState } from "react";
import type { CatalogRow } from "@/lib/catalog-types";
import type { HomeEvent, HomePreview as Preview } from "@/lib/homepage";

const fmt = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const rank = (n: number | null) => (n == null ? "rang –" : `rang ${n.toFixed(2).replace(".", ",")}`);

function Tile({ e, hero, onOpen }: { e: HomeEvent; hero?: boolean; onOpen: (id: string) => void }) {
  return (
    <button onClick={() => onOpen(e.id)} className={`flex flex-col justify-end rounded-xl border border-line bg-[linear-gradient(160deg,#163459,#06162B)] p-4 text-left hover:border-blue ${hero ? "min-h-[220px]" : "min-h-[140px]"}`}>
      <span className="text-xs text-muted">{e.startAt ? fmt.format(new Date(e.startAt)) : "date inconnue"} · {rank(e.rank)}{e.hasImage ? "" : " · sans image"}</span>
      <span className={`disp mt-1 font-semibold leading-tight ${hero ? "text-2xl" : "text-base"}`}>{e.title}</span>
      {e.venue && <span className="mt-1 text-sm text-[#C9D2DE]">{e.venue}</span>}
    </button>
  );
}

// What visitors see on the homepage right now, read through the public API.
export function HomePreview({ onOpen }: { onOpen: (id: string) => void }) {
  const [p, setP] = useState<Preview>();
  const [pinned, setPinned] = useState<CatalogRow[]>([]);
  const [err, setErr] = useState(false);

  useEffect(() => {
    fetch("/api/catalog/home").then((r) => (r.ok ? r.json() : Promise.reject(new Error()))).then(setP).catch(() => setErr(true));
    fetch("/api/catalog?tab=pinned").then((r) => (r.ok ? r.json() : { rows: [] })).then((x: { rows: CatalogRow[] }) => setPinned(x.rows)).catch(() => {});
  }, []);

  const noImage = pinned.filter((r) => !r.has_image && r.live && !r.hidden);
  if (err) return <p role="alert" className="text-alert">Le site public ne répond pas : impossible de lire l&apos;accueil. Voir le contrôle « API publique » dans la vue d&apos;ensemble.</p>;
  if (!p) return <p className="text-muted">Lecture de l&apos;accueil du site…</p>;
  return (
    <div className="flex flex-col gap-4">
      <p className="m-0 max-w-[70ch] text-sm text-muted">L&apos;accueil tel que les visiteurs le voient (cache du site compris). À la une : le premier événement du jour avec une image. Sélection : les 4 meilleurs de la semaine. Les épinglés passent devant.</p>
      {noImage.map((r) => (
        <p key={r.id} className="m-0 text-sm text-amber">« {r.title} » est épinglé mais n&apos;a pas d&apos;image : il ne peut pas être à la une.</p>
      ))}
      {p.hero ? <Tile e={p.hero} hero onOpen={onOpen} /> : <p className="text-alert">Aucun événement à la une : l&apos;accueil est vide.</p>}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {p.selection.map((e) => <Tile key={e.id} e={e} onOpen={onOpen} />)}
      </div>
    </div>
  );
}
