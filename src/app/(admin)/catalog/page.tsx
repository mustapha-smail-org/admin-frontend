import { PageHead } from "@/components/ui";
import { CatalogList } from "./CatalogList";

export const dynamic = "force-dynamic";

export default function CatalogPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHead title="Catalogue" text="Corrigez, masquez ou mettez en avant un événement." />
      <CatalogList />
    </div>
  );
}
