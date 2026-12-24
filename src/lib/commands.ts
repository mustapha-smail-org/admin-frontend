import type { IconName } from "@/components/Icon";
import { presets } from "@/lib/range";

// Client-safe: navigation and palette commands shared by the shell.
export type NavItem = { href: string; label: string; short: string; key: string; icon: IconName };
export const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  { label: "Suivi", items: [
    { href: "/", label: "Vue d’ensemble", short: "Accueil", key: "o", icon: "home" },
    { href: "/audience", label: "Audience", short: "Audience", key: "a", icon: "chart" },
  ] },
  { label: "Contenu", items: [
    { href: "/catalog", label: "Catalogue", short: "Catalogue", key: "c", icon: "grid" },
    { href: "/inbox", label: "Messages", short: "Messages", key: "m", icon: "inbox" },
  ] },
  { label: "Système", items: [
    { href: "/alerts", label: "Alertes", short: "Alertes", key: "l", icon: "bell" },
    { href: "/connections", label: "Connexions", short: "Connexions", key: "x", icon: "plug" },
    { href: "/settings", label: "Réglages", short: "Réglages", key: "r", icon: "cog" },
  ] },
];
export const NAV = NAV_GROUPS.flatMap((g) => g.items);
// Phone bar: the four daily screens; the others open from "Plus".
export const MAIN = ["/", "/catalog", "/inbox", "/alerts"];

export type Action = "run-checks" | "test-alert" | "logout";
export type Command = { id: string; group: string; label: string; icon: IconName; keys?: string; href?: string; action?: Action };

export const commands = (today: string): Command[] => [
  ...NAV.map((n): Command => ({ id: `go:${n.href}`, group: "Aller à", label: n.label, icon: n.icon, keys: `G ${n.key.toUpperCase()}`, href: n.href })),
  { id: "do:run", group: "Agir", label: "Relancer les contrôles", icon: "refresh", action: "run-checks" },
  { id: "do:test", group: "Agir", label: "Envoyer une alerte test", icon: "send", action: "test-alert" },
  { id: "do:rule", group: "Agir", label: "Créer une alerte", icon: "plus", href: "/alerts?tab=rules&new=1" },
  { id: "go:quiet", group: "Aller à", label: "Notifications et heures calmes", icon: "moon", href: "/alerts?tab=notifications" },
  { id: "go:problems", group: "Aller à", label: "Événements à corriger", icon: "warn", href: "/catalog?tab=problems" },
  { id: "go:home", group: "Aller à", label: "Accueil du site", icon: "grid", href: "/catalog?tab=home" },
  { id: "go:journal", group: "Aller à", label: "Journal", icon: "list", href: "/settings#journal" },
  ...presets(today).map((p): Command => ({ id: `range:${p.key}`, group: "Audience", label: p.label, icon: "cal", href: `/audience?p=${p.key}` })),
  { id: "do:logout", group: "Agir", label: "Se déconnecter", icon: "exit", action: "logout" },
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
