import { PageHead } from "@/components/ui";
import { listConfig } from "@/lib/settings-db";
import { Enrichment } from "./Enrichment";
import { Journal } from "./Journal";
import { Sessions } from "./Sessions";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const rows = await listConfig();
  return (
    <div className="flex flex-col gap-10">
      <PageHead title="Réglages" text="L’enrichissement, le journal et les sessions. Les alertes ont leur propre écran." />
      <Enrichment rows={rows.map(({ key, type, value }) => ({ key, type, value }))} />
      <Journal />
      <Sessions />
    </div>
  );
}
