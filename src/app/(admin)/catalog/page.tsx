import { Suspense } from "react";
import { CatalogList } from "./CatalogList";

export const dynamic = "force-dynamic";

export default function CatalogPage() {
  return (
    <section aria-labelledby="cat-h" className="flex flex-col gap-5">
      <div>
        <h1 id="cat-h" className="h1 m-0">Catalogue</h1>
        <p className="mt-1.5 text-muted">Corrigez, masquez ou mettez en avant un événement. Chaque action est inscrite au journal.</p>
      </div>
      <Suspense fallback={<p className="text-muted">Chargement…</p>}>
        <CatalogList />
      </Suspense>
    </section>
  );
}
