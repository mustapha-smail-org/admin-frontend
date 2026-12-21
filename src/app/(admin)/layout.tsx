import { redirect } from "next/navigation";
import { AdminShell } from "@/components/AdminShell";
import { withTimeout } from "@/lib/checks";
import { isAuthenticated } from "@/lib/guard";
import { alertStates, hasActiveAlert, openInboxCount } from "@/lib/ops";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  if (!(await isAuthenticated())) redirect("/login");
  // Nav badges only: a slow or failing DB never blocks the page.
  const [states, inbox] = await Promise.allSettled([withTimeout(alertStates(), 2_000), withTimeout(openInboxCount(), 2_000)]);
  const alert = states.status === "fulfilled" && hasActiveAlert(states.value);
  return <AdminShell alert={alert} openCount={inbox.status === "fulfilled" ? inbox.value : undefined}>{children}</AdminShell>;
}
