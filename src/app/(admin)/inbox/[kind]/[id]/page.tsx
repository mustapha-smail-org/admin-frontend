import Link from "next/link";
import { notFound } from "next/navigation";
import { EventPhoto } from "@/components/EventPhoto";
import { Icon } from "@/components/Icon";
import { getDetail } from "@/lib/catalog-db";
import { getItem } from "@/lib/inbox-db";
import { isId, isKind, TYPE_LABEL } from "@/lib/inbox-types";
import { STATUS_LABEL } from "../../labels";
import { EventButtons, Treatment } from "./Treatment";

export const dynamic = "force-dynamic";

const fmt = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", dateStyle: "long", timeStyle: "short" });
const ADVICE: Record<string, string> = {
  EVENT_CANCELLED: "Vérifiez sur paris.fr, puis masquez l’événement s’il est bien annulé.",
  INCORRECT_INFORMATION: "La donnée vient de paris.fr. Relancez Gemini seulement si c’est sa lecture qui est fausse.",
  BROKEN_LINK: "Testez le lien sur le site. Il vient de paris.fr et peut revenir au prochain import.",
  INAPPROPRIATE_CONTENT: "Lisez la fiche et masquez-la si le signalement est fondé.",
};

export default async function InboxItemPage({ params }: { params: Promise<{ kind: string; id: string }> }) {
  const { kind, id } = await params;
  if (!isKind(kind) || !isId(id)) notFound();
  const item = await getItem(kind, id);
  if (!item) notFound();
  // The message stays readable even if its event cannot be read.
  const event = item.event_id ? await getDetail(item.event_id).catch(() => undefined) : undefined;

  return (
    <article aria-labelledby="msg-h" className="flex max-w-[720px] flex-col gap-5">
      <Link href="/inbox" className="btn btn-quiet self-start lg:hidden"><Icon name="back" />Messages</Link>
      <header>
        <p className="text-[13px] text-muted">{TYPE_LABEL[item.type] ?? item.type}, reçu le {fmt.format(new Date(item.created_at))}, {STATUS_LABEL[item.status].toLowerCase()}</p>
        <h2 id="msg-h" className="text-[21px] leading-tight tracking-tight">{item.event_title ?? (kind === "feedback" ? "Avis d’un visiteur" : `Signalement nº ${item.id}`)}</h2>
        {item.email && <p className="text-[13px] text-muted">De {item.email}</p>}
      </header>
      <p className="whitespace-pre-wrap break-words text-base">{item.message}</p>
      {item.event_id && (
        <section className="list" aria-label="Événement concerné">
          <div className="flex flex-wrap items-center gap-3 p-3">
            <span className="photo h-16 w-24 flex-none"><EventPhoto src={event?.image_url} /></span>
            <span className="min-w-0 flex-[1_1_150px]"><strong className="block truncate font-medium">{event ? event.venue_name ?? "Lieu inconnu" : "Fiche illisible"}</strong><span className="text-[13px] text-muted">{event?.start_date ? fmt.format(new Date(event.start_date)) : ""}{event?.hidden && " (masqué)"}</span></span>
            <EventButtons eventId={item.event_id} />
          </div>
          {ADVICE[item.type] && <p className="p-3 text-[13px] text-muted">{ADVICE[item.type]}</p>}
        </section>
      )}
      <Treatment key={`${item.status}:${item.internal_note ?? ""}`} kind={kind} id={item.id} type={item.type} status={item.status} note={item.internal_note ?? ""} eventId={event && !event.hidden ? event.id : undefined} />
    </article>
  );
}
