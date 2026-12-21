// Client-safe: navigation and palette commands shared by the shell.
export type NavItem = { href: string; label: string; short: string; key: string; icon: string };

export const NAV: NavItem[] = [
  { href: "/", label: "Vue d'ensemble", short: "Accueil", key: "o", icon: "M3 12h4l3-8 4 16 3-8h4" },
  { href: "/catalog", label: "Catalogue", short: "Catalogue", key: "c", icon: "M4 5h16v14H4zM4 9h16M9 9v10" },
  { href: "/audience", label: "Audience", short: "Audience", key: "a", icon: "M4 19V10M10 19V5M16 19v-7M22 19H2" },
  { href: "/inbox", label: "Boîte de réception", short: "Messages", key: "i", icon: "M3 13h5l2 3h4l2-3h5M5 5h14l2 8v6H3v-6z" },
  { href: "/settings", label: "Réglages", short: "Réglages", key: "s", icon: "M4 7h10M18 7h2M4 17h4M12 17h8M14 5v4M8 15v4" },
];

export type Command = { id: string; group: string; label: string; keys?: string; href?: string; action?: "test-alert" | "logout" };

export const COMMANDS: Command[] = [
  ...NAV.map((n) => ({ id: `go:${n.href}`, group: "Aller à", label: n.label, keys: `G ${n.key.toUpperCase()}`, href: n.href })),
  { id: "go:problems", group: "Aller à", label: "Événements à corriger", href: "/catalog?tab=problems" },
  { id: "go:home", group: "Aller à", label: "Aperçu de l'accueil du site", href: "/catalog?tab=home" },
  { id: "go:journal", group: "Aller à", label: "Journal d'audit", href: "/settings?tab=journal" },
  { id: "go:alerts", group: "Aller à", label: "Réglages des alertes", href: "/settings?tab=alerts" },
  { id: "do:test", group: "Action", label: "Envoyer une alerte test sur Telegram", action: "test-alert" },
  { id: "do:logout", group: "Action", label: "Se déconnecter", action: "logout" },
];

const fold = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

// Every word of the query must appear in the group or label, accents ignored.
export function filterCommands<T extends { group: string; label: string }>(cmds: T[], q: string): T[] {
  const words = fold(q).split(/\s+/).filter(Boolean);
  if (!words.length) return cmds;
  return cmds.filter((c) => {
    const text = fold(`${c.group} ${c.label}`);
    return words.every((w) => text.includes(w));
  });
}

// "g" then a screen letter, as in Linear. Returns the href to open, if any.
export function sequenceHref(prev: string | undefined, key: string): string | undefined {
  if (prev !== "g") return undefined;
  return NAV.find((n) => n.key === key.toLowerCase())?.href;
}

export const isActive = (pathname: string, href: string) => (href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/"));
