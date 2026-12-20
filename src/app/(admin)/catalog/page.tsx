import { redirect } from "next/navigation";
import { isAuthenticated } from "@/lib/guard";
import { CatalogList } from "./CatalogList";

export const dynamic = "force-dynamic";

export default async function CatalogPage() {
  if (!(await isAuthenticated())) redirect("/login");
  return (
    <section className="space-y-6">
      <div>
        <p className="eyebrow mb-2">Catalogue</p>
        <h1 className="text-2xl font-semibold">Modération des événements</h1>
      </div>
      <CatalogList />
    </section>
  );
}
