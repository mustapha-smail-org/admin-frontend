"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { isActive, NAV, sequenceHref } from "@/lib/commands";
import { CommandPalette } from "./CommandPalette";
import { ToastProvider } from "./Toast";

const Pin = ({ size = 22 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
    <path fill="var(--red)" d="M12 2c-3.9 0-7 3.1-7 7 0 5 7 13 7 13s7-8 7-13c0-3.9-3.1-7-7-7Zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5Z" />
  </svg>
);
const Icon = ({ d, size = 16 }: { d: string; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
);
const Search = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
);

const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName));

export function AdminShell({ children, alert = false, openCount }: { children: React.ReactNode; alert?: boolean; openCount?: number }) {
  const pathname = usePathname() ?? "/";
  const router = useRouter();
  const [palette, setPalette] = useState(false);
  const prevKey = useRef<string>(undefined);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setPalette((p) => !p); return; }
      if (typing(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      const href = sequenceHref(prevKey.current, e.key);
      prevKey.current = e.key.toLowerCase();
      if (href) { prevKey.current = undefined; router.push(href); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router]);

  async function logout() {
    await fetch("/api/logout", { method: "POST" });
    router.replace("/login");
  }

  const count = (href: string) => (href === "/inbox" && openCount ? String(openCount) : "");
  const dot = (href: string) => href === "/" && alert;
  const title = NAV.find((n) => isActive(pathname, n.href))?.label ?? "Paname Spot";

  return (
    <ToastProvider>
      <div className="flex min-h-screen flex-col md:flex-row">
        {/* Phone: top bar */}
        <div className="sticky top-0 z-30 flex items-center gap-2.5 border-b border-line bg-navy px-4 py-2.5 md:hidden">
          <Pin size={20} />
          <span className="flex-1 font-display text-[15px] font-semibold text-ink">{title}</span>
          <button onClick={() => setPalette(true)} aria-label="Chercher ou agir" className="btn min-h-11 min-w-11 p-0"><Search /></button>
        </div>

        {/* Desktop: sidebar */}
        <aside className="sticky top-0 hidden h-screen w-[260px] shrink-0 flex-col gap-5 border-r border-line bg-navy px-3.5 py-5 md:flex">
          <span className="flex items-center gap-2.5 px-2 font-display text-[15px] font-semibold text-ink">
            <Pin /> Paname Spot <span className="font-sans text-xs font-normal text-muted">régie</span>
          </span>
          <button onClick={() => setPalette(true)} className="btn justify-start text-muted">
            <Search /><span className="flex-1 text-left">Chercher ou agir</span><kbd>⌘K</kbd>
          </button>
          <nav aria-label="Navigation principale" className="flex flex-col gap-0.5">
            {NAV.map((n) => {
              const on = isActive(pathname, n.href);
              return (
                <Link key={n.href} href={n.href} aria-current={on ? "page" : undefined}
                  className={`flex min-h-10 items-center gap-2.5 rounded-[7px] px-2.5 ${on ? "bg-[#10294A] text-ink" : "text-[#9FB0C6] hover:text-ink"}`}>
                  <Icon d={n.icon} />
                  <span className="flex-1 whitespace-nowrap">{n.label}</span>
                  {dot(n.href) && <span className="h-[7px] w-[7px] rounded-full bg-red"><span className="sr-only">une alerte en cours</span></span>}
                  <span className="text-xs text-muted">{count(n.href)}</span>
                  <kbd>G {n.key.toUpperCase()}</kbd>
                </Link>
              );
            })}
          </nav>
          <div className="mt-auto flex flex-col gap-1.5 border-t border-line px-2.5 pt-3 text-xs text-muted">
            <span>Contrôles toutes les 15 min</span>
            <span>Résumé Telegram chaque jour à 09:00</span>
            <button onClick={() => void logout()} className="self-start py-1.5 text-[#B7C3D3] hover:text-ink">Se déconnecter</button>
          </div>
        </aside>

        <main className="min-w-0 flex-1 px-4 pb-28 pt-5 md:px-[clamp(16px,3vw,40px)] md:pb-12 md:pt-7">{children}</main>

        {/* Phone: bottom tab bar */}
        <nav aria-label="Navigation mobile" className="fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-navy px-1 pb-[calc(6px+env(safe-area-inset-bottom))] pt-1.5 md:hidden">
          {NAV.map((n) => {
            const on = isActive(pathname, n.href);
            return (
              <Link key={n.href} href={n.href} aria-current={on ? "page" : undefined}
                className={`relative flex min-h-[52px] flex-1 flex-col items-center justify-center gap-0.5 text-[11px] ${on ? "text-ink" : "text-[#9FB0C6]"}`}>
                <Icon d={n.icon} size={20} />
                {n.short}
                {(dot(n.href) || count(n.href)) && <span aria-hidden="true" className={`absolute left-1/2 top-1.5 ml-2 h-[7px] w-[7px] rounded-full ${dot(n.href) ? "bg-red" : "bg-blue"}`} />}
              </Link>
            );
          })}
        </nav>
      </div>
      {palette && <CommandPalette onClose={() => setPalette(false)} />}
    </ToastProvider>
  );
}
