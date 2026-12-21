import { Suspense } from "react";
import { CHECKS } from "@/lib/checks";
import { listAlerts, listConfig } from "@/lib/settings-db";
import { SettingsTabs } from "./SettingsTabs";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const [config, alerts] = await Promise.all([listConfig(), listAlerts()]);
  const labels = Object.fromEntries(CHECKS.map((c) => [c.key, c.label]));
  return (
    <section aria-labelledby="set-h" className="flex max-w-[1000px] flex-col gap-5">
      <h1 id="set-h" className="h1 m-0">Réglages</h1>
      <Suspense>
        <SettingsTabs config={JSON.parse(JSON.stringify(config))} alerts={JSON.parse(JSON.stringify(alerts))} labels={labels} />
      </Suspense>
    </section>
  );
}
