import Link from "next/link";
import { notFound } from "next/navigation";
import { isAuthenticated } from "@/lib/guard";
import { getItem } from "@/lib/inbox-db";
import { isId, isKind } from "@/lib/inbox-types";
import { STATUS_LABEL } from "../../labels";
import { StatusForm } from "./StatusForm";

export const dynamic = "force-dynamic";

export default async function InboxItemPage({ params }: { params: Promise<{ kind: string; id: string }> }) {
  if (!(await isAuthenticated())) notFound();
  const { kind, id } = await params;
  if (!isKind(kind) || !isId(id)) notFound();
  const item = await getItem(kind, id);
  if (!item) notFound();

  return (
    <section className="max-w-2xl space-y-5">
      <Link href="/inbox" className="text-sm text-muted hover:underline">← Boîte de réception</Link>
      <div>
        <p className="eyebrow mb-2">{kind === "feedback" ? "Retour" : "Signalement"} · {item.type} · {STATUS_LABEL[item.status]}</p>
        <h1 className="text-2xl font-semibold">{item.event_title ?? `#${item.id}`}</h1>
        {item.event_slug && <p className="mt-1 text-sm text-muted">{item.event_slug}</p>}
      </div>
      <p className="whitespace-pre-wrap rounded-lg border border-line bg-card p-4 text-sm">{item.message}</p>
      <p className="text-sm">
        <span className="font-medium">Email : </span>
        {item.email ?? "non renseigné"}
      </p>
      <StatusForm kind={kind} id={item.id} status={item.status} note={item.internal_note ?? ""} />
    </section>
  );
}
