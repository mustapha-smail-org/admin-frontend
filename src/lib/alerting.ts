import { DEFAULT_NOTIF, inQuiet, ruleText, type DestLevel, type NotifSettings, type NotifType } from "@/lib/admin-settings";
import { DEFAULT_CHECKS, show, type ChecksSettings, type Judged } from "@/lib/check-defs";
import { recordTick } from "@/lib/check-history";
import { judgeAll, runAllChecks, withTimeout, type Readings } from "@/lib/checks";
import { getPool } from "@/lib/db";
import { gaDay } from "@/lib/ga";
import { TYPE_LABEL } from "@/lib/inbox-types";
import { alertStates, lastRun, newMessages, openInboxCount, yesterdayCounts, type AlertState } from "@/lib/ops";
import { paris } from "@/lib/range";
import { measure, triggered } from "@/lib/rules";
import { loadAdminSettings } from "@/lib/settings-db";
import { notify } from "@/lib/telegram";

const HOUR = 3_600_000;
const ACTOR = "checker";
const DIGEST_KEY = "daily-digest";

export type Outcome = "envoyée" | "envoi raté" | "pas confirmée" | "heures calmes" | "coupée" | "type désactivé";
export type Decision = { at: number; label: string; level: "crit" | "warn" | "ok"; outcome: Outcome };

// On globalThis: the checker and the route handlers load separate copies of this module.
// shortcut: in memory, so a restart restarts the confirmation count and loses held recap lines
// (alerts still active are sent after the quiet hours anyway); move to a table if that matters.
type Store = { streaks: Map<string, number>; held: string[]; decisions: Decision[]; running?: Promise<Judged[]>; started?: boolean };
const root = globalThis as { __alerting?: Store };
const store = (): Store => (root.__alerting ??= { streaks: new Map(), held: [], decisions: [] });

export const decisions = (): Decision[] => store().decisions;
function decide(d: Decision): void {
  const list = store().decisions;
  list.unshift(d);
  list.length = Math.min(list.length, 50);
}

const setState = (key: string, active: boolean, handled: boolean) =>
  getPool().query("select admin_api.set_alert_state($1, $2, $3, $4)", [key, active ? "red" : "green", ACTOR, handled]);

const link = () => `${process.env.ADMIN_ORIGIN ?? "https://admin.panamespot.fr"}/`;

type Kind = "critical" | "info" | "digest";
const accepts = (level: DestLevel, kind: Kind) => level === "all" || level === kind;

// True when at least one destination got it: retrying would repeat the message for that one.
async function deliver(n: NotifSettings, kind: Kind, text: string): Promise<boolean> {
  if (!n.on) return false;
  const targets = n.destinations.filter((d) => d.on && accepts(d.level, kind));
  return (await Promise.all(targets.map((d) => notify(text, d.chat)))).includes(true);
}

type Signal = {
  key: string; label: string; level: "crit" | "warn"; active: boolean;
  text: string; // without the [CRITIQUE] / [OK] head
  type: NotifType; reminder: number; mutedBy?: string;
  silent?: boolean; // tracked, but another signal speaks for it
};
type Message = { text: string; kind: Kind; label: string; level: Decision["level"]; done: () => Promise<unknown> };

const HEAD = { crit: "[CRITIQUE]", warn: "[À SURVEILLER]", ok: "[OK]" } as const;
const time = (d: Date) => new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit" }).format(d);

// One signal against its saved state. last_notified_at also marks "nothing to say", so
// an alert that was never told does not announce its recovery.
async function follow(s: Signal, states: Map<string, AlertState>, n: NotifSettings, now: Date): Promise<Message | undefined> {
  const prev = states.get(s.key), was = prev?.status === "red";
  const muted = states.get(s.mutedBy ?? s.key)?.muted_until;
  const isMuted = muted != null && new Date(muted) > now;
  const told = prev?.last_notified_at != null && new Date(prev.last_notified_at) >= new Date(prev.since);
  const changed = was !== s.active;
  const level = s.active ? s.level : "ok";
  const log = (outcome: Outcome) => changed && decide({ at: now.getTime(), label: s.label, level, outcome });
  const settle = (handled: boolean) => (changed || !prev || handled ? setState(s.key, s.active, handled) : Promise.resolve());

  let due: boolean;
  if (s.active) {
    const age = prev?.last_notified_at ? now.getTime() - new Date(prev.last_notified_at).getTime() : 0;
    due = !was || !told || (s.reminder > 0 && age >= s.reminder * HOUR);
  } else {
    due = was ? told : prev?.status === "green" && prev.last_notified_at != null && !told;
    if (was && !told) {
      if (store().held.length && !s.silent) store().held.push(`${time(now)} ${HEAD.ok} ${s.text}`);
      await settle(true);
      return undefined;
    }
  }
  if (!due) { await settle(false); return undefined; }

  const { hour, weekday } = paris(now);
  const quiet = inQuiet(n.quiet, hour, weekday) && !(s.active && s.level === "crit" && n.quiet.passCritical);
  const blocked: Outcome | undefined = isMuted ? "coupée" : !n.on || !n.types[s.active ? s.type : "back"] ? "type désactivé" : quiet ? "heures calmes" : undefined;
  if (s.silent || blocked) {
    if (blocked && !s.silent) {
      log(blocked);
      if (quiet && !isMuted && changed && n.quiet.recap) store().held.push(`${time(now)} ${HEAD[level]} ${s.text}`);
    }
    // A blocked alert stays untold and goes out once allowed; a blocked recovery is dropped.
    await settle(!s.active || !!s.silent);
    return undefined;
  }
  await settle(false);
  return {
    text: `${HEAD[level]} ${s.text}`, kind: s.level === "crit" ? "critical" : "info", label: s.label, level,
    done: () => setState(s.key, s.active, true),
  };
}

function checkSignals(r: Judged, states: Map<string, AlertState>, c: ChecksSettings, n: NotifSettings, now: Date): Signal[] {
  if (r.level === "unknown") return []; // a source outage must not reset an alert or fake a recovery
  const { streaks } = store();
  const count = (key: string, on: boolean) => {
    const before = streaks.get(key) ?? 0, next = on ? before + 1 : 0;
    streaks.set(key, next);
    if (key === r.key && !on && before > 0 && before < c.confirm && states.get(key)?.status !== "red") {
      decide({ at: now.getTime(), label: r.label, level: "crit", outcome: "pas confirmée" });
    }
    return on && (next >= c.confirm || states.get(key)?.status === "red");
  };
  const why = r.level === "ok" || r.level === "off" ? r.value : r.bad.join(", ");
  const easing = r.level === "warn" && states.get(r.key)?.status === "red" ? "plus critique, encore à surveiller, " : "";
  const text = `${r.label} : ${easing}${why}${r.detail ? ` (${r.detail})` : ""}`;
  const warnKey = `${r.key}:warn`;
  const crit: Signal = { key: r.key, label: r.label, level: "crit", active: count(r.key, r.level === "crit"), text, type: "crit", reminder: n.reminder };
  const warnActive = count(warnKey, r.level === "warn" || r.level === "crit");
  if (!n.types.warn && states.get(warnKey)?.status !== "red") return [crit];
  const criticalSpeaks = r.level === "crit" || states.get(r.key)?.status === "red";
  return [crit, { key: warnKey, label: r.label, level: "warn", active: warnActive, text, type: "warn", reminder: 0, mutedBy: r.key, silent: criticalSpeaks }];
}

async function ruleSignals(readings: Readings, n: NotifSettings): Promise<Signal[]> {
  const found = await Promise.all(n.rules.filter((r) => r.on).map(async (rule): Promise<Signal | undefined> => {
    // A figure we cannot read says nothing: no alert, no recovery.
    const m = await withTimeout(measure(rule.metric, readings), 8_000).catch(() => undefined);
    if (!m) return undefined;
    const text = `${ruleText(rule)} (actuellement ${show(m.value)}${m.base === undefined ? "" : `, moyenne ${show(m.base)}`})`;
    return { key: `rule:${rule.id}`, label: ruleText(rule), level: "warn", active: triggered(rule, m), text, type: "warn", reminder: 0 };
  }));
  return found.filter((s) => s !== undefined);
}

async function send(messages: Message[], n: NotifSettings, now: Date): Promise<void> {
  const { hour, weekday } = paris(now), s = store();
  // First check after the quiet hours: one recap instead of a burst.
  if (s.held.length && !inQuiet(n.quiet, hour, weekday)) {
    const still = messages.filter((m) => m.level !== "ok");
    const text = ["Récapitulatif des heures calmes", ...s.held, ...(still.length ? ["", "Toujours en cours :", ...still.map((m) => m.text)] : []), link()].join("\n");
    if (!(await deliver(n, "info", text))) return; // everything stays pending for the next check
    s.held = [];
    for (const m of still) await m.done();
    messages = messages.filter((m) => m.level === "ok");
  }
  for (const m of messages) {
    // A failed send stays untold, so the next check retries it.
    const ok = await deliver(n, m.kind, `${m.text}\n${link()}`);
    decide({ at: now.getTime(), label: m.label, level: m.level, outcome: ok ? "envoyée" : "envoi raté" });
    if (ok) await m.done();
  }
}

export async function applyAlerts(results: Judged[], readings: Readings, c: ChecksSettings, n: NotifSettings, now = new Date()): Promise<void> {
  const states = new Map((await alertStates()).map((s) => [s.check_key, s]));
  const signals = [
    ...results.flatMap((r) => checkSignals(r, states, c, n, now)),
    // A rule's own switch decides, not the "À surveiller" type.
    ...(await ruleSignals(readings, n)),
  ];
  const messages: Message[] = [];
  for (const s of signals) {
    const own = s.key.startsWith("rule:") ? { ...n, types: { ...n.types, warn: true } } : n;
    try {
      const m = await follow(s, states, own, now);
      if (m) messages.push(m);
    } catch (err) {
      console.error(`alert ${s.key}: ${err instanceof Error ? err.name : "error"}`);
    }
  }
  await send(messages, n, now);
}

const many = (count: number, one: string, more: string) => (count === 1 ? one : `${count} ${more}`);

// New reports, feedback and imports. The time of the last message is kept in alert_state.
export async function sendNews(n: NotifSettings, now = new Date()): Promise<void> {
  const { hour, weekday } = paris(now);
  if (!n.on || inQuiet(n.quiet, hour, weekday)) return;
  const states = new Map((await alertStates()).map((s) => [s.check_key, s]));
  const news = {
    report: async (since: Date) => {
      const l = await newMessages("report", since);
      return l.length ? `${many(l.length, "Nouveau signalement", "nouveaux signalements")} : ${TYPE_LABEL[l[0].type] ?? l[0].type}${l[0].event_title ? `, « ${l[0].event_title} »` : ""}\n${link()}inbox` : undefined;
    },
    feedback: async (since: Date) => {
      const l = await newMessages("feedback", since);
      return l.length ? `${many(l.length, "Nouvel avis", "nouveaux avis")} : ${TYPE_LABEL[l[0].type] ?? l[0].type}\n${link()}inbox` : undefined;
    },
    import: async (since: Date) => {
      const run = await lastRun("INGESTION", "SUCCESS");
      return run?.finished_at && new Date(run.finished_at) > since ? `Import paris.fr terminé : ${run.counts.published ?? 0} publiés` : undefined;
    },
  };
  for (const type of ["report", "feedback", "import"] as const) {
    if (!n.types[type]) continue;
    const key = `event:${type}`, last = states.get(key)?.last_notified_at;
    if (!last) { await setState(key, false, true); continue; } // first run: start counting from now
    // A type switched back on does not announce old messages.
    const text = await news[type](new Date(Math.max(new Date(last).getTime(), now.getTime() - 24 * HOUR)));
    if (text && await deliver(n, "info", text)) await setState(key, false, true);
  }
}

const settled = <T,>(r: PromiseSettledResult<T>) => (r.status === "fulfilled" ? r.value : undefined);

// From the chosen hour, once per Paris day. The day is claimed in alert_state before sending,
// so a restart never sends twice (at worst a failed send is skipped for that day).
export async function sendDigestIfDue(n: NotifSettings, now = new Date()): Promise<boolean> {
  const today = paris(now);
  if (!n.on || !n.digest.on || today.hour < n.digest.hour) return false;
  const last = (await alertStates()).find((s) => s.check_key === DIGEST_KEY)?.last_notified_at;
  if (last && paris(new Date(last)).date === today.date) return false;
  await setState(DIGEST_KEY, false, true);

  const [ga, counts, inbox] = await Promise.allSettled([gaDay("yesterday"), yesterdayCounts(today.date), openInboxCount()]);
  const g = settled(ga), c = settled(counts), i = settled(inbox);
  await deliver(n, "digest", [
    `Paname Spot, résumé d'hier`,
    `Visiteurs : ${g ? g.users : "indisponible"}`,
    `Import : ${c ? `${c.published} publiés` : "indisponible"}`,
    `Enrichissement : ${c ? `${c.enriched} enrichis` : "indisponible"}`,
    `Messages : ${i ?? "indisponible"} ouverts`,
  ].join("\n"));
  return true;
}

// Security message: it ignores the quiet hours, and unreadable settings do not silence it.
export async function notifyLogin(text: string): Promise<void> {
  const n = await withTimeout(loadAdminSettings(), 3_000).then((s) => s.notif, () => DEFAULT_NOTIF);
  if (n.types.login) await deliver(n, "info", text);
}

const step = (name: string, fn: () => Promise<unknown>) =>
  fn().catch((err) => console.error(`checker ${name}: ${err instanceof Error ? err.name : "error"}`));

// One full check. Concurrent callers (timer, "Relancer") share the same run.
export function runChecks(): Promise<Judged[]> {
  const s = store();
  s.running ??= (async () => {
    const readings = await runAllChecks();
    recordTick(readings);
    const saved = await loadAdminSettings().catch(() => undefined);
    const results = judgeAll(readings, saved?.checks ?? DEFAULT_CHECKS);
    // Without the database there is no alert state either, so nothing can be sent safely.
    if (saved) {
      await step("alerts", () => applyAlerts(results, readings, saved.checks, saved.notif));
      await step("news", () => sendNews(saved.notif));
      await step("digest", () => sendDigestIfDue(saved.notif));
    } else console.error("checker: settings unreadable, alerts skipped");
    return results;
  })().finally(() => { s.running = undefined; });
  return s.running;
}

export function startChecker(everyMs = 15 * 60_000): void {
  const s = store();
  if (s.started) return;
  s.started = true;
  const tick = () => void step("tick", runChecks);
  setInterval(tick, everyMs).unref();
  tick();
}
