"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { COMMANDS, filterCommands, type Command } from "@/lib/commands";
import { latestFetcher } from "@/lib/latest";
import type { CatalogRow } from "@/lib/catalog-types";
import { useToast } from "./Toast";

// One instance of this screen at a time, so one fetcher: a newer request aborts the older one.
const load = latestFetcher();

type Item = Command & { eventId?: string };

export function CommandPalette({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const [events, setEvents] = useState<Item[]>([]);

  // Event titles come from the catalogue search, 2 characters minimum like the Catalogue screen.
  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) return;
    const t = setTimeout(() => {
      load<{ rows: CatalogRow[] }>(`/api/catalog?${new URLSearchParams({ tab: "all", q: term })}`)
        .then((page) => page && setEvents(page.rows.slice(0, 6).map((r) => ({ id: `ev:${r.id}`, group: "Événement", label: r.title, eventId: r.id }))))
        .catch(() => setEvents([]));
    }, 150);
    return () => clearTimeout(t);
  }, [q]);

  const items: Item[] = [...filterCommands(COMMANDS, q), ...(q.trim().length >= 2 ? events : [])];

  async function run(item: Item | undefined) {
    if (!item) return;
    onClose();
    if (item.eventId) router.push(`/catalog?event=${encodeURIComponent(item.eventId)}`);
    else if (item.href) router.push(item.href);
    else if (item.action === "test-alert") {
      const res = await fetch("/api/settings/test-alert", { method: "POST" }).catch(() => undefined);
      const ok = res?.ok && ((await res.json()) as { ok?: boolean }).ok;
      toast(ok ? "Alerte test envoyée sur Telegram" : "Envoi impossible : vérifiez le bot Telegram");
    } else if (item.action === "logout") {
      await fetch("/api/logout", { method: "POST" }).catch(() => undefined);
      router.replace("/login");
    }
  }

  function onKey(e: React.KeyboardEvent) {
    if (e.key === "Escape") onClose();
    else if (e.key === "ArrowDown") { e.preventDefault(); setActive((i) => Math.min(i + 1, items.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)); }
    else if (e.key === "Enter") { e.preventDefault(); void run(items[active]); }
  }

  return (
    <div className="fixed inset-0 z-40 flex items-start justify-center px-3 pt-[72px]">
      {/* Backdrop: clicking outside closes; Échap does the same from the keyboard. */}
      <button type="button" tabIndex={-1} aria-label="Fermer la palette" onClick={onClose} className="absolute inset-0 cursor-default bg-[rgba(2,8,18,.65)]" />
      <div role="dialog" aria-modal="true" aria-label="Palette de commandes" className="relative w-full max-w-[620px] overflow-hidden rounded-[14px] border border-[#2A4870] bg-[#0B2240] shadow-2xl">
        <div className="flex items-center gap-2.5 border-b border-line-strong px-3.5 py-3">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" className="text-muted"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
          <input autoFocus aria-label="Commande ou événement" aria-controls="palette-list" aria-activedescendant={items[active] ? `cmd-${active}` : undefined}
            value={q} onChange={(e) => { setQ(e.target.value); setActive(0); }} onKeyDown={onKey}
            placeholder="Une action, un écran, un événement…" className="min-h-9 min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-muted" />
          <button onClick={onClose} aria-label="Fermer"><kbd>Échap</kbd></button>
        </div>
        <ul id="palette-list" role="listbox" aria-label="Résultats" className="max-h-[60vh] overflow-y-auto p-1.5">
          {items.map((c, i) => (
            <li key={c.id} id={`cmd-${i}`} role="option" aria-selected={i === active}>
              <button onClick={() => void run(c)} onMouseMove={() => setActive(i)}
                className={`flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left ${i === active ? "bg-[#163459]" : ""}`}>
                <span className="hidden w-[76px] shrink-0 text-xs text-muted sm:block">{c.group}</span>
                <span className="flex-1 truncate text-ink">{c.label}</span>
                {c.keys && <kbd>{c.keys}</kbd>}
              </button>
            </li>
          ))}
          {items.length === 0 && <li className="px-3 py-4 text-muted">Rien ne correspond. Essayez un titre d&apos;événement ou « alerte ».</li>}
        </ul>
        <p className="hidden border-t border-line-strong px-4 py-2.5 text-xs text-muted sm:block">Entrée lance la ligne choisie. Chaque action est inscrite au journal.</p>
      </div>
    </div>
  );
}
