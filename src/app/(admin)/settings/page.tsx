import { redirect } from "next/navigation";
import { isAuthenticated } from "@/lib/guard";
import { listAlerts, listConfig } from "@/lib/settings-db";
import { SettingsTabs } from "./SettingsTabs";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  if (!(await isAuthenticated())) redirect("/login");
  const [config, alerts] = await Promise.all([listConfig(), listAlerts()]);
  return (
    <section className="space-y-6">
      <div>
        <p className="eyebrow mb-2">Réglages</p>
        <h1 className="text-2xl font-semibold">Configuration du back office</h1>
      </div>
      <SettingsTabs config={JSON.parse(JSON.stringify(config))} alerts={JSON.parse(JSON.stringify(alerts))} />
    </section>
  );
}
