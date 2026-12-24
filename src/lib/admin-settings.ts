import { CHECK_DEFS, checkDef, DEFAULT_CHECKS, type ChecksSettings, type Limits } from "@/lib/check-defs";

// Client-safe: the two JSON documents saved in runtime_config, their defaults and their rules.
export const NOTIF_TYPES = {
  crit: ["Alerte critique", "Un contrôle dépasse son seuil critique"],
  warn: ["À surveiller", "Un contrôle dépasse son premier seuil"],
  back: ["Retour à la normale", "Après une alerte envoyée"],
  report: ["Nouveau signalement", "Un visiteur signale un événement"],
  feedback: ["Nouvel avis", "Un visiteur écrit un avis"],
  import: ["Import terminé", "Nombre d’événements publiés"],
  login: ["Nouvelle connexion", "Quelqu’un ouvre la régie. Passe aussi pendant les heures calmes"],
} as const;
export type NotifType = keyof typeof NOTIF_TYPES;

export const DEST_LEVELS = { all: "Tout", critical: "Critiques seulement", digest: "Résumé du matin seulement" } as const;
export type DestLevel = keyof typeof DEST_LEVELS;
// chat "" is the server's own TELEGRAM_CHAT_ID.
export type Destination = { id: string; name: string; chat: string; level: DestLevel; on: boolean };

export const RULE_METRICS = {
  visitors: { label: "Visiteurs par jour", change: true },
  clicks: { label: "Clics Google par jour", change: true },
  live: { label: "Événements en ligne", change: false },
  reports: { label: "Signalements ouverts", change: false },
  endedClicks: { label: "Clics Google sur des pages terminées", change: false },
} as const;
export type RuleMetric = keyof typeof RULE_METRICS;
export const RULE_OPS = { above: "passe au-dessus de", below: "passe sous", drop: "baisse de plus de", rise: "monte de plus de" } as const;
export type RuleOp = keyof typeof RULE_OPS;
export const isChange = (op: RuleOp) => op === "drop" || op === "rise";
export type Rule = { id: string; metric: RuleMetric; op: RuleOp; value: number; on: boolean };
export const ruleText = (r: Rule) => `${RULE_METRICS[r.metric].label} ${RULE_OPS[r.op]} ${r.value}${isChange(r.op) ? " %" : ""}`;

export type NotifSettings = {
  on: boolean;
  types: Record<NotifType, boolean>;
  quiet: { on: boolean; from: number; to: number; days: "all" | "week" | "weekend"; passCritical: boolean; recap: boolean };
  reminder: 0 | 6 | 24; // hours; 0 = never
  digest: { on: boolean; hour: number };
  destinations: Destination[];
  rules: Rule[];
};
export const DEFAULT_NOTIF: NotifSettings = {
  on: true,
  types: { crit: true, warn: false, back: true, report: true, feedback: false, import: false, login: true },
  quiet: { on: false, from: 22, to: 8, days: "all", passCritical: true, recap: true },
  reminder: 24,
  digest: { on: true, hour: 9 },
  destinations: [{ id: "main", name: "Telegram principal", chat: "", level: "all", on: true }],
  rules: [],
};

export const MAX_DESTINATIONS = 10;
export const MAX_RULES = 20;
export const isChatId = (v: unknown): v is string => typeof v === "string" && /^-?\d{5,20}$/.test(v);

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const obj = (v: unknown): Obj => (isObj(v) ? v : {});
const own = <T extends object>(o: T, k: unknown): k is keyof T & string => typeof k === "string" && Object.hasOwn(o, k);

// Reading keeps every valid part and falls back to the default for the rest.
// Writing (strict) refuses the document at the first invalid part.
class Reader {
  constructor(private readonly strict: boolean) {}
  pick<T>(v: unknown, ok: boolean, fallback: T): T {
    if (ok) return v as T;
    if (this.strict) throw new Error("invalid input");
    return fallback;
  }
  bool = (v: unknown, d: boolean) => this.pick(v, typeof v === "boolean", d);
  oneOf = <T>(v: unknown, all: readonly T[], d: T) => this.pick(v, all.includes(v as T), d);
  hour = (v: unknown, d: number) => this.pick(v, Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 23, d);
  list<T>(v: unknown, max: number, d: T[], read: (x: Obj) => T | undefined): T[] {
    if (!this.pick(v, Array.isArray(v) && v.length <= max, undefined)) return d;
    return (v as unknown[]).flatMap((x) => {
      const item = isObj(x) ? read(x) : undefined;
      this.pick(item, item !== undefined, undefined);
      return item === undefined ? [] : [item];
    });
  }
}

function parse(raw: unknown): unknown {
  if (typeof raw !== "string") return raw;
  try { return JSON.parse(raw); } catch { return undefined; }
}
const isId = (v: unknown) => typeof v === "string" && /^[a-z0-9-]{1,40}$/.test(v);

export function readChecks(raw: unknown, strict = false): ChecksSettings {
  const o = obj(parse(raw)), r = new Reader(strict), limits: ChecksSettings["limits"] = {};
  for (const [check, metrics] of Object.entries(obj(o.limits))) {
    const def = checkDef(check);
    r.pick(def, !!def, undefined);
    for (const [key, v] of Object.entries(obj(metrics))) {
      const m = def?.metrics.find((x) => x.key === key);
      const [w, c] = Array.isArray(v) && v.length === 2 ? v : [];
      const inRange = (n: unknown) => typeof n === "number" && !!m && n >= m.min && n <= m.max;
      const ok = !!m && inRange(w) && inRange(c) && (m.bad === "high" ? w <= c : w >= c);
      if (r.pick(v, ok, undefined)) (limits[check] ??= {})[key] = [w, c] as Limits;
    }
  }
  const off = r.pick<string[]>(o.off, Array.isArray(o.off) && o.off.every((k) => CHECK_DEFS.some((d) => d.key === k)), DEFAULT_CHECKS.off);
  return { confirm: r.oneOf(o.confirm, [1, 2, 3] as const, DEFAULT_CHECKS.confirm), off: [...new Set(off)], limits };
}

export function readNotif(raw: unknown, strict = false): NotifSettings {
  const o = obj(parse(raw)), r = new Reader(strict), d = DEFAULT_NOTIF;
  const q = obj(o.quiet), dg = obj(o.digest), t = obj(o.types);
  return {
    on: r.bool(o.on, d.on),
    types: Object.fromEntries(Object.keys(NOTIF_TYPES).map((k) => [k, r.bool(t[k], d.types[k as NotifType])])) as NotifSettings["types"],
    quiet: {
      on: r.bool(q.on, d.quiet.on), from: r.hour(q.from, d.quiet.from), to: r.hour(q.to, d.quiet.to),
      days: r.oneOf(q.days, ["all", "week", "weekend"] as const, d.quiet.days),
      passCritical: r.bool(q.passCritical, d.quiet.passCritical), recap: r.bool(q.recap, d.quiet.recap),
    },
    reminder: r.oneOf(o.reminder, [0, 6, 24] as const, d.reminder),
    digest: { on: r.bool(dg.on, d.digest.on), hour: r.hour(dg.hour, d.digest.hour) },
    destinations: r.list<Destination>(o.destinations, MAX_DESTINATIONS, d.destinations, (x) => {
      const name = typeof x.name === "string" ? x.name.trim() : "";
      const ok = isId(x.id) && name.length > 0 && name.length <= 40 && (x.chat === "" || isChatId(x.chat)) && own(DEST_LEVELS, x.level) && typeof x.on === "boolean";
      return ok ? { id: x.id as string, name, chat: x.chat as string, level: x.level as DestLevel, on: x.on as boolean } : undefined;
    }),
    rules: r.list<Rule>(o.rules, MAX_RULES, d.rules, (x) => {
      const ok = isId(x.id) && own(RULE_METRICS, x.metric) && own(RULE_OPS, x.op) && typeof x.on === "boolean"
        && typeof x.value === "number" && Number.isFinite(x.value) && x.value > 0 && x.value <= 1_000_000
        && (!isChange(x.op as RuleOp) || RULE_METRICS[x.metric as RuleMetric].change);
      return ok ? { id: x.id as string, metric: x.metric as RuleMetric, op: x.op as RuleOp, value: x.value as number, on: x.on as boolean } : undefined;
    }),
  };
}

// In quiet hours at this Paris hour and weekday (0 = Sunday)? A night belongs to the day it starts on.
export function inQuiet(q: NotifSettings["quiet"], hour: number, weekday: number): boolean {
  if (!q.on || q.from === q.to) return false;
  const overnight = q.from > q.to;
  if (overnight ? hour < q.to || hour >= q.from : hour >= q.from && hour < q.to) {
    const day = overnight && hour < q.to ? (weekday + 6) % 7 : weekday;
    const weekend = day === 0 || day === 6;
    return q.days === "all" || (q.days === "weekend") === weekend;
  }
  return false;
}
