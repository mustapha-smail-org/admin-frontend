"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

const NAV = [
  { href: "/", label: "Vue d'ensemble" },
  { href: "/audience", label: "Audience" },
  { href: "/catalog", label: "Catalogue" },
  { href: "/inbox", label: "Boîte de réception" },
  { href: "/settings", label: "Réglages" },
];

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "/";
  const router = useRouter();
  async function logout() {
    await fetch("/api/logout", { method: "POST" });
    router.replace("/login");
  }
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/"));

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <aside className="flex shrink-0 flex-col gap-6 border-b border-line bg-navy px-4 py-5 text-on-navy md:w-60 md:border-b-0 md:border-r">
        <span className="flex items-center gap-2 font-display text-sm font-semibold">
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" className="text-red">
            <path fill="currentColor" d="M12 2c-3.9 0-7 3.1-7 7 0 5 7 13 7 13s7-8 7-13c0-3.9-3.1-7-7-7Zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5Z" />
          </svg>
          Paname Spot <span className="opacity-60">· Admin</span>
        </span>
        <nav aria-label="Navigation principale" className="flex gap-1 overflow-x-auto md:flex-col">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive(item.href) ? "page" : undefined}
              className={`whitespace-nowrap rounded-md px-3 py-2 text-sm ${isActive(item.href) ? "bg-white/10 font-medium" : "opacity-75 hover:opacity-100"}`}
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <button onClick={logout} className="mt-auto self-start rounded-md px-3 py-2 text-sm opacity-75 hover:opacity-100">
          Déconnexion
        </button>
      </aside>
      <main className="flex-1 px-6 py-8">{children}</main>
    </div>
  );
}
