import Link from "next/link";
import { notFound } from "next/navigation";
import { getItem } from "@/lib/inbox-db";
import { isId, isKind, TYPE_LABEL } from "@/lib/inbox-types";
import { STATUS_LABEL } from "../../labels";
import { EventActions } from "./EventActions";
import { StatusForm } from "./StatusForm";
import { publicSite } from "@/lib/site";

export const dynamic = "force-dynamic";

const fmt = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", dateStyle: "long", timeStyle: "short" });

export default async function InboxItemPage({ params }: { params: Promise<{ kind: string; id: string }> }) {
  const { kind, id } = await params;
  if (!isKind(kind) || !isId(id)) notFound();
  const item = await getItem(kind, id);
  if (!item) notFound();
  const site = publicSite();
  const publicUrl = site && item.event_slug ? `${site}/events/${encodeURIComponent(item.event_slug)}` : undefined;

  return (
    <article aria-labelledby="msg-h" className="flex max-w-[720px] flex-col gap-5">
      <Link href="/inbox" className="btn self-start md:hidden">Retour aux messages</Link>
      <header>
        <p className="m-0 text-sm text-muted">{kind === "feedback" ? "Avis" : "Signalement"} #{item.id}, {TYPE_LABEL[item.type] ?? item.type}, {STATUS_LABEL[item.status]}</p>
        <h2 id="msg-h" className="mt-1 text-2xl font-semibold leading-tight">{item.event_title ?? (kind === "feedback" ? "Avis d'un visiteur" : `Signalement #${item.id}`)}</h2>
        <p className="mt-1 text-sm text-muted">Reçu le {fmt.format(new Date(item.created_at))}{item.email ? `, de ${item.email}` : ", sans email"}</p>
      </header>
      <p className="m-0 whitespace-pre-wrap rounded-xl border border-line bg-card p-4 text-fg">{item.message}</p>
      {kind === "report" && item.event_id && (
        <EventActions reportId={item.id} type={item.type} eventId={item.event_id} publicUrl={publicUrl} resolved={item.status === "RESOLVED"} />
      )}
      <StatusForm kind={kind} id={item.id} status={item.status} note={item.internal_note ?? ""} />
    </article>
  );
}
