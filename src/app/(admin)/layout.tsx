import { redirect } from "next/navigation";
import { AdminShell } from "@/components/AdminShell";
import { isAuthenticated } from "@/lib/guard";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  if (!(await isAuthenticated())) redirect("/login");
  return <AdminShell>{children}</AdminShell>;
}
