"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition } from "react";
import { Icon } from "@/components/Icon";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  const router = useRouter();
  // refresh reads the data again; reset alone would only redraw the failed page.
  const retry = () => startTransition(() => { router.refresh(); reset(); });
  return (
    <div role="alert" className="empty">
      <Icon name="crit" className="text-crit" />
      <h1 className="text-2xl">Cette page n’a pas pu se charger</h1>
      <p className="text-muted">Le plus souvent, la base de données n’a pas répondu à temps. Rien n’est perdu et le site public n’est pas touché.</p>
      <div className="flex flex-wrap justify-center gap-2">
        <button type="button" className="btn btn-primary" onClick={retry}><Icon name="refresh" />Réessayer</button>
        <Link href="/connections" className="btn">Voir les connexions</Link>
      </div>
    </div>
  );
}
