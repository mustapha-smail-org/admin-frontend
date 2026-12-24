"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { isActive, MAIN, NAV, NAV_GROUPS, sequenceHref } from "@/lib/commands";
import { CommandPalette } from "./CommandPalette";
import { Dialog } from "./Dialog";
import { Icon, Logo } from "./Icon";
import { ToastProvider } from "./Toast";
import { Tooltip } from "./Tooltip";
import { IconButton } from "./ui";
import { useActions } from "./useActions";
import { useMedia, useStored } from "./useStored";

type Badges = { alerts?: number; messages?: number; lastCheck?: string };
const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName));

const SHORTCUTS: [string, string][] = [
  ["Chercher ou agir", "⌘K"], ...NAV.map((n): [string, string] => [n.label, `G puis ${n.key.toUpperCase()}`]),
  ["Choisir la période, dans Audience", "D"], ["Replier le menu", "B"], ["Fermer un panneau", "Échap"], ["Cette aide", "?"],
];

function Badge({ href, alerts, messages }: Badges & { href: string }) {
  if (href === "/alerts" && alerts) return <span className="badge badge-red">{alerts}<span className="sr-only"> alertes critiques</span></span>;
  if (href === "/inbox" && messages) return <span className="badge">{messages}<span className="sr-only"> messages ouverts</span></span>;
  return null;
}

function NavGroup({ group, rail, pathname, badges }: { group: (typeof NAV_GROUPS)[number]; rail: boolean; pathname: string; badges: Badges }) {
  const [state, setState] = useStored(`nav:${group.label}`, "open");
  const open = rail || state === "open";
  return (
    <nav aria-label={group.label} className="flex flex-col gap-0.5">
      {!rail && (
        <button type="button" className="fold min-h-8 w-full px-2.5 text-[13px] text-muted hover:text-ink" aria-expanded={open} onClick={() => setState(open ? "shut" : "open")}>
          <Icon name="down" className="chev" /><span className="flex-1">{group.label}</span>
          {!open && group.items.map((n) => <Badge key={n.href} href={n.href} {...badges} />)}
        </button>
      )}
      {open && group.items.map((n) => (
        <Link key={n.href} href={n.href} className="nav-item" aria-current={isActive(pathname, n.href) ? "page" : undefined}
          aria-label={rail ? n.label : undefined} data-tip={rail ? n.label : undefined} data-tip-side="right">
          <Icon name={n.icon} /><span className="label flex-1">{n.label}</span><Badge href={n.href} {...badges} />
        </Link>
      ))}
    </nav>
  );
}

function Shell({ children, ...badges }: Badges & { children: React.ReactNode }) {
  const pathname = usePathname() ?? "/";
  const router = useRouter();
  const { checking, runChecks, logout } = useActions();
  const [layer, setLayer] = useState<"palette" | "more" | "keys">();
  const [choice, setChoice] = useStored("rail", "");
  const narrow = useMedia("(max-width: 1100px)");
  const rail = choice ? choice === "on" : narrow;
  const prevKey = useRef<string>(undefined);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setLayer((l) => (l === "palette" ? undefined : "palette"));
        return;
      }
      if (typing(e.target) || e.metaKey || e.ctrlKey || e.altKey || document.querySelector("dialog[open]")) return;
      const href = sequenceHref(prevKey.current, e.key);
      prevKey.current = e.key.toLowerCase();
      if (href) { prevKey.current = undefined; router.push(href); }
      else if (e.key === "?") setLayer("keys");
      else if (e.key.toLowerCase() === "b") setChoice(rail ? "off" : "on");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router, rail, setChoice]);

  const close = () => setLayer(undefined);
  const group = NAV_GROUPS.find((g) => g.items.some((n) => isActive(pathname, n.href)));
  const page = NAV.find((n) => isActive(pathname, n.href));
  const others = NAV.filter((n) => !MAIN.includes(n.href));

  return (
    <div className={`shell ${rail ? "rail" : ""}`}>
      <a href="#main" className="btn btn-primary sr-only z-50 focus:not-sr-only focus:fixed focus:left-3 focus:top-3">Aller au contenu</a>
      <aside className="side" aria-label="Menu">
        <div className={`flex items-center gap-2.5 ${rail ? "flex-col" : "pl-2"}`}>
          <Logo /><span className="label disp flex-1 font-semibold">Paname Spot</span>
          <IconButton icon="panel" label={rail ? "Déplier le menu (B)" : "Replier le menu (B)"} aria-expanded={!rail} data-tip-side={rail ? "right" : undefined}
            className="btn-quiet" onClick={() => setChoice(rail ? "off" : "on")} />
        </div>
        {NAV_GROUPS.map((g) => <NavGroup key={g.label} group={g} rail={rail} pathname={pathname} badges={badges} />)}
        <div className="mt-auto flex flex-col gap-1">
          {!rail && badges.lastCheck && <p className="px-2.5 text-[13px] text-muted">Dernier contrôle à {badges.lastCheck}</p>}
          <button type="button" className="nav-item" aria-label={rail ? "Raccourcis" : undefined} data-tip={rail ? "Raccourcis (?)" : undefined} data-tip-side="right" onClick={() => setLayer("keys")}>
            <Icon name="key" /><span className="label flex-1">Raccourcis</span>{!rail && <kbd>?</kbd>}
          </button>
          <button type="button" className="nav-item" aria-label={rail ? "Se déconnecter" : undefined} data-tip={rail ? "Se déconnecter" : undefined} data-tip-side="right" onClick={() => void logout()}>
            <Icon name="exit" /><span className="label flex-1">Se déconnecter</span>
          </button>
        </div>
      </aside>

      <div>
        <header className="sticky top-0 z-20 flex min-h-14 items-center gap-2 border-b border-line bg-bg px-4 md:px-6">
          <span className="md:hidden"><Logo size={24} /></span>
          <p className="flex flex-1 items-center gap-2 truncate">
            <span className="hidden text-muted md:inline">{group?.label}</span><span className="hidden text-muted md:inline" aria-hidden="true">/</span>
            <strong className="truncate font-semibold">{page?.label ?? "Paname Spot"}</strong>
          </p>
          <button type="button" className="btn hidden min-w-[210px] font-normal text-muted md:inline-flex" onClick={() => setLayer("palette")}>
            <Icon name="search" /><span className="flex-1">Chercher ou agir</span><kbd>⌘K</kbd>
          </button>
          <IconButton icon="search" label="Chercher ou agir" className="md:hidden" onClick={() => setLayer("palette")} />
          <IconButton icon="refresh" label="Relancer les contrôles" className="btn-quiet" busy={checking} disabled={checking} onClick={() => void runChecks()} />
        </header>
        <main id="main" className="mx-auto max-w-[1240px] px-4 pb-28 pt-6 md:px-6 md:pb-14 md:pt-8">{children}</main>
      </div>

      <nav aria-label="Navigation mobile" className="bottom">
        {MAIN.map((href) => {
          const n = NAV.find((x) => x.href === href)!;
          return (
            <Link key={href} href={href} aria-current={isActive(pathname, href) ? "page" : undefined}>
              <Icon name={n.icon} />{n.short}<Badge href={href} {...badges} />
            </Link>
          );
        })}
        <button type="button" aria-haspopup="dialog" aria-current={others.some((n) => isActive(pathname, n.href)) ? "page" : undefined} onClick={() => setLayer("more")}>
          <Icon name="more" />Plus
        </button>
      </nav>

      {layer === "palette" && <CommandPalette onClose={close} />}
      {layer === "more" && (
        <Dialog title="Plus" onClose={close}>
          {others.map((n) => <Link key={n.href} href={n.href} className="menu-item" onClick={close}><Icon name={n.icon} />{n.label}</Link>)}
          <button type="button" className="menu-item" onClick={() => void logout()}><Icon name="exit" />Se déconnecter</button>
        </Dialog>
      )}
      {layer === "keys" && (
        <Dialog title="Raccourcis" onClose={close}>
          <ul>{SHORTCUTS.map(([what, keys]) => <li key={what} className="flex min-h-9 items-center justify-between gap-3">{what}<kbd className="always">{keys}</kbd></li>)}</ul>
        </Dialog>
      )}
      <Tooltip />
    </div>
  );
}

export const AdminShell = (props: Badges & { children: React.ReactNode }) => <ToastProvider><Shell {...props} /></ToastProvider>;
