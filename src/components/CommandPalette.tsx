"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { CatalogRow } from "@/lib/catalog-types";
import { commands, filterCommands, type Command } from "@/lib/commands";
import { latestFetcher } from "@/lib/latest";
import { paris } from "@/lib/range";
import { Dialog } from "./Dialog";
import { Icon } from "./Icon";
import { IconButton } from "./ui";
import { useActions } from "./useActions";

// One palette at a time, so one fetcher: a newer request aborts the older one.
const load = latestFetcher();

export function CommandPalette({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const { runChecks, testAlert, logout } = useActions();
  const [all] = useState(() => commands(paris().date));
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const [events, setEvents] = useState<Command[]>([]);
  const term = q.trim();

  // Event titles come from the catalogue search, 2 characters minimum like the Catalogue screen.
  useEffect(() => {
    if (term.length < 2) return;
    const t = setTimeout(() => {
      load<{ rows: CatalogRow[] }>(`/api/catalog?${new URLSearchParams({ tab: "all", q: term })}`)
        .then((page) => page && setEvents(page.rows.slice(0, 6).map((r) => ({
          id: `ev:${r.id}`, group: "Événement", label: r.title, icon: "grid", href: `/catalog?tab=all&event=${encodeURIComponent(r.id)}`,
        }))))
        .catch(() => setEvents([]));
    }, 150);
    return () => clearTimeout(t);
  }, [term]);

  // Without a query, only the screens and the actions: a short list is quicker to choose from.
  const items = term ? [...filterCommands(all, q).slice(0, 9), ...(term.length >= 2 ? events : [])] : all.filter((c) => c.group !== "Audience");

  function run(item: Command | undefined) {
    if (!item) return;
    onClose();
    if (item.href) router.push(item.href);
    else if (item.action === "run-checks") void runChecks();
    else if (item.action === "test-alert") void testAlert();
    else if (item.action === "logout") void logout();
  }

  function move(to: number) {
    setActive(to);
    document.getElementById(`cmd-${to}`)?.scrollIntoView({ block: "nearest" });
  }
  function onKey(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") { e.preventDefault(); move(Math.min(active + 1, items.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); move(Math.max(active - 1, 0)); }
    else if (e.key === "Enter") { e.preventDefault(); run(items[active]); }
  }

  return (
    <Dialog title="Chercher ou agir" kind="palette" bare onClose={onClose}>
      <div className="sticky top-0 z-10 flex gap-2 border-b border-line bg-card p-3">
        <input data-first role="combobox" aria-expanded="true" aria-controls="palette-list" aria-activedescendant={items[active] ? `cmd-${active}` : undefined}
          aria-label="Chercher ou agir" autoComplete="off" className="fld" placeholder="Une action, un écran, un événement"
          value={q} onChange={(e) => { setQ(e.target.value); setActive(0); }} onKeyDown={onKey} />
        <IconButton icon="x" label="Fermer" className="btn-quiet" onClick={onClose} />
      </div>
      <div id="palette-list" role="listbox" aria-label="Résultats" className="p-2">
        {items.map((c, i) => (
          <button key={c.id} id={`cmd-${i}`} type="button" role="option" aria-selected={i === active} tabIndex={-1} className="menu-item"
            onClick={() => run(c)} onPointerMove={() => setActive(i)}>
            <Icon name={c.icon} className="text-muted" /><span className="flex-1 truncate">{c.label}</span>
            {c.keys ? <kbd>{c.keys}</kbd> : <span className="text-[13px] text-muted">{c.group}</span>}
          </button>
        ))}
        {items.length === 0 && <p className="p-4 text-muted">Rien ne correspond. Essayez un titre d’événement ou « alerte ».</p>}
      </div>
    </Dialog>
  );
}
