import { PageHead } from "@/components/ui";
import { isConnection } from "@/lib/connection-types";
import { serviceAccount } from "@/lib/connections";
import { ConnectionList } from "./ConnectionList";

export const dynamic = "force-dynamic";

export default async function ConnectionsPage({ searchParams }: { searchParams: Promise<{ fix?: string }> }) {
  const { fix } = await searchParams;
  return (
    <div className="flex flex-col gap-6">
      <PageHead title="Connexions" text="Les services dont la régie a besoin, testés à l’ouverture de cette page." />
      <ConnectionList account={serviceAccount()} fix={isConnection(fix) ? fix : undefined} />
    </div>
  );
}
