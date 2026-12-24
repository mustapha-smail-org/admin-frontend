// Client-safe: what each check measures and how a reading becomes a level.
export type Level = "ok" | "warn" | "crit" | "unknown" | "off";
export const LEVEL_NAME: Record<Level, string> = { ok: "Normal", warn: "À surveiller", crit: "Critique", unknown: "Pas de réponse", off: "Non surveillé" };
export type Limits = [warn: number, crit: number];
export type Preset = "Souple" | "Équilibré" | "Strict";
export const PRESETS: Preset[] = ["Souple", "Équilibré", "Strict"];

export type Metric = {
  key: string; label: string; unit: string;
  bad: "high" | "low"; // which side of the limit is a problem
  min: number; max: number; step: number;
  presets: Record<Preset, Limits>;
};
// fixed: safety rules without a threshold, in plain words.
export type CheckDef = { key: string; label: string; href: string; fixed?: string; help?: string; metrics: Metric[] };

const metric = (
  key: string, label: string, unit: string, bad: Metric["bad"], [min, max, step]: [number, number, number],
  soft: Limits, balanced: Limits, strict: Limits,
): Metric => ({ key, label, unit, bad, min, max, step, presets: { Souple: soft, Équilibré: balanced, Strict: strict } });

export const CHECK_DEFS: CheckDef[] = [
  { key: "publicApi", label: "API publique", href: "/alerts?check=publicApi", fixed: "Critique si le site ne répond pas ou renvoie une erreur.",
    help: "Quelques erreurs pendant un déploiement sont normales. Si elles reviennent sans déploiement, regardez le contrôle Base de données, puis les journaux de catalog-service.", metrics: [
    metric("success", "Requêtes réussies", "%", "low", [80, 100, 0.5], [92, 85], [95, 90], [99, 97]),
    metric("response", "Temps de réponse", "s", "high", [0, 8, 0.5], [3, 6], [2, 5], [1, 3]),
  ] },
  { key: "mapTiles", label: "Fonds de carte", href: "/connections", fixed: "Critique si CARTO renvoie une image filigranée ou une erreur.", metrics: [] },
  { key: "sitemap", label: "Sitemap", href: "/catalog", fixed: "Critique si le sitemap ne répond pas.", metrics: [
    metric("coverage", "Événements présents", "%", "low", [0, 100, 1], [60, 30], [80, 50], [95, 80]),
    metric("ended", "Événements terminés encore listés", "", "high", [0, 400, 1], [150, 300], [50, 200], [1, 50]),
  ] },
  { key: "import", label: "Import paris.fr", href: "/catalog", fixed: "Critique si un import n’a rien publié.", metrics: [
    metric("age", "Dernier import réussi", "h", "high", [0, 96, 1], [36, 72], [26, 48], [25, 30]),
  ] },
  { key: "enrichment", label: "Enrichissement", href: "/catalog?tab=unenriched", fixed: "Critique si aucun passage depuis 30 min, ou deux fois le délai réglé.", metrics: [
    metric("pending", "Événements en attente", "", "high", [0, 800, 10], [400, 700], [200, 500], [50, 200]),
    metric("invalid", "Réponses invalides", "%", "high", [0, 60, 1], [30, 50], [20, 40], [5, 20]),
  ] },
  { key: "quota", label: "Quota Gemini", href: "/settings", metrics: [
    metric("used", "Budget du jour utilisé", "%", "high", [0, 100, 1], [95, 100], [90, 100], [70, 90]),
  ] },
  { key: "freshness", label: "Fraîcheur des données", href: "/catalog", fixed: "Critique à 1 000 événements en ligne ou moins.", metrics: [
    metric("age", "Donnée la plus récente", "h", "high", [0, 168, 1], [72, 120], [48, 96], [24, 48]),
  ] },
  { key: "dataQuality", label: "Qualité des fiches", href: "/catalog?tab=problems", metrics: [
    metric("inverted", "Horaires inversés", "", "high", [0, 60, 1], [15, 50], [5, 30], [1, 10]),
    metric("noCoords", "Sans coordonnées", "%", "high", [0, 30, 1], [10, 20], [5, 15], [2, 5]),
  ] },
  { key: "database", label: "Base de données", href: "/connections", metrics: [
    metric("storage", "Stockage utilisé", "%", "high", [0, 100, 1], [90, 97], [80, 95], [60, 80]),
    metric("connections", "Connexions utilisées", "%", "high", [0, 100, 1], [90, 97], [80, 95], [60, 80]),
  ] },
  { key: "server", label: "Serveur", href: "/alerts?check=server", metrics: [
    metric("disk", "Disque utilisé", "%", "high", [0, 100, 1], [90, 97], [85, 95], [70, 85]),
    metric("memory", "Mémoire disponible", "%", "low", [0, 100, 1], [7, 3], [10, 5], [25, 10]),
  ] },
];
export const checkDef = (key: string) => CHECK_DEFS.find((c) => c.key === key);

export type ChecksSettings = {
  confirm: 1 | 2 | 3; // critical readings in a row before an alert
  off: string[];
  limits: Record<string, Record<string, Limits>>; // only what differs from "Équilibré"
};
export const DEFAULT_CHECKS: ChecksSettings = { confirm: 2, off: [], limits: {} };

// values: measured numbers by metric key. fail: a fixed rule is broken. unknown: nothing to judge.
// facts: what lies behind the numbers, shown when the check is opened.
export type Reading = { values: Record<string, number>; fail?: string; unknown?: string; detail?: string; facts?: [label: string, value: string][] };
export type Judged = { key: string; label: string; level: Level; value: string; detail?: string; bad: string[] };

export const limitsOf = (s: ChecksSettings, check: string, m: Metric): Limits => s.limits[check]?.[m.key] ?? m.presets.Équilibré;
export const levelOf = (m: Metric, [warn, crit]: Limits, v: number): "ok" | "warn" | "crit" => {
  const past = (limit: number) => (m.bad === "high" ? v >= limit : v < limit);
  if (past(crit)) return "crit";
  return past(warn) ? "warn" : "ok";
};

const RANK: Record<Level, number> = { off: 0, ok: 1, unknown: 2, warn: 3, crit: 4 };
export const worst = (levels: Level[]): Level => levels.reduce((a, b) => (RANK[b] > RANK[a] ? b : a), "off");

const nf = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });
export const show = (v: number, unit = "") => `${nf.format(v)}${unit ? ` ${unit}` : ""}`;

export function judge(def: CheckDef, r: Reading, s: ChecksSettings): Judged {
  const base = { key: def.key, label: def.label, detail: r.detail, bad: [] as string[] };
  const measured = def.metrics.filter((m) => m.key in r.values);
  const value = r.fail ?? r.unknown ?? (measured.map((m) => show(r.values[m.key], m.unit)).join(" · ") || "OK");
  if (s.off.includes(def.key)) return { ...base, level: "off", value };
  if (r.unknown) return { ...base, level: "unknown", value };
  const levels = measured.map((m) => ({ m, level: levelOf(m, limitsOf(s, def.key, m), r.values[m.key]) }));
  const bad = levels.filter((l) => l.level !== "ok").map(({ m }) => `${m.label} : ${show(r.values[m.key], m.unit)}`);
  return { ...base, value, bad: r.fail ? [r.fail, ...bad] : bad, level: r.fail ? "crit" : worst(["ok", ...levels.map((l) => l.level)]) };
}

export function presetOf(def: CheckDef, s: ChecksSettings): Preset | undefined {
  return PRESETS.find((p) => def.metrics.every((m) => {
    const [w, c] = limitsOf(s, def.key, m);
    return m.presets[p][0] === w && m.presets[p][1] === c;
  }));
}

// How many alerts these readings (oldest first) would have sent with these settings.
export function alertCount(def: CheckDef, readings: Reading[], s: ChecksSettings): number {
  let run = 0, alerts = 0;
  for (const r of readings) {
    const { level } = judge(def, r, s);
    if (level === "unknown") continue;
    run = level === "crit" ? run + 1 : 0;
    if (run === s.confirm) alerts++;
  }
  return alerts;
}
