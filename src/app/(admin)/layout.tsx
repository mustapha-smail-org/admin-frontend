import { redirect } from "next/navigation";
import { AdminShell } from "@/components/AdminShell";
import { latestTick } from "@/lib/check-history";
import { withTimeout } from "@/lib/checks";
import { isAuthenticated } from "@/lib/guard";
import { activeAlerts, alertStates, openInboxCount } from "@/lib/ops";

export const dynamic = "force-dynamic";

const time = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit" });

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  if (!(await isAuthenticated())) redirect("/login");
  // Nav badges only: a slow or failing DB never blocks the page.
  const [states, inbox] = await Promise.allSettled([withTimeout(alertStates(), 2_000), withTimeout(openInboxCount(), 2_000)]);
  const tick = latestTick();
  return (
    <AdminShell alerts={states.status === "fulfilled" ? activeAlerts(states.value) : undefined}
      messages={inbox.status === "fulfilled" ? inbox.value : undefined} lastCheck={tick && time.format(tick.at)}>
      {children}
    </AdminShell>
  );
}
