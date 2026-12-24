import { Icon } from "@/components/Icon";
import { LevelMark } from "@/components/ui";
import { problemReasons, type CatalogRow } from "@/lib/catalog-types";

const dateFmt = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
export const when = (d: string | null) => (d ? dateFmt.format(new Date(d)) : "date inconnue");
export const pinnedNow = (r: { pinned_until: string | null }) => !!r.pinned_until && new Date(r.pinned_until) > new Date();
export const rank = (n?: number | null) => (n == null ? "Rang inconnu" : `Rang ${n.toFixed(2).replace(".", ",")}`);

// The one thing worth knowing about an event in a list.
export function EventState({ r }: { r: CatalogRow }) {
  const problem = problemReasons(r).find((p) => !p.text.startsWith("Masqué"));
  if (r.hidden) return <LevelMark level="off">Masqué</LevelMark>;
  if (problem) return problem.text === "Terminé" ? <span className="text-[13px] text-muted">Terminé</span> : <LevelMark level={problem.bad ? "crit" : "warn"}>{problem.text}</LevelMark>;
  if (pinnedNow(r)) return <span className="level text-sky"><Icon name="pin" />Épinglé</span>;
  return <span className="text-[13px] text-muted">{rank(r.rank_score)}</span>;
}
