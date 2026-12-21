import { recordTick } from "@/lib/check-history";
import { runAllChecks, type CheckResult } from "@/lib/checks";
import { getPool } from "@/lib/db";
import { gaDay } from "@/lib/ga";
import { openInboxCount, yesterdayCounts } from "@/lib/ops";
import { notify } from "@/lib/telegram";

const DAY = 24 * 3_600_000;
const ACTOR = "checker";
const DIGEST_KEY = "daily-digest";

type State = { check_key: string; status: string; since: Date; last_notified_at: Date | null; muted_until: Date | null };

const setState = (key: string, status: string, notified: boolean) =>
  getPool().query("select admin_api.set_alert_state($1, $2, $3, $4)", [key, status, ACTOR, notified]);

// One message on green→red and red→green, a reminder every 24 h while red, nothing while muted.
// "unknown" is not stored: a source outage must not reset a red streak or fake a recovery.
export async function applyAlerts(results: CheckResult[], now = new Date()): Promise<void> {
  const { rows } = await getPool().query("select check_key, status, since, last_notified_at, muted_until from admin_api.alert_state_v");
  const states = new Map((rows as State[]).map((r) => [r.check_key, r]));
  const link = `${process.env.ADMIN_ORIGIN ?? "https://admin.panamespot.fr"}/`;
  for (const r of results) {
    if (r.status === "unknown") continue;
    try {
      const prev = states.get(r.key);
      const wasRed = prev?.status === "red";
      const muted = prev?.muted_until != null && new Date(prev.muted_until) > now;
      const lastSent = prev?.last_notified_at ? new Date(prev.last_notified_at).getTime() : undefined;
      // No message yet for this episode (last one predates the status change): a failed send is retried.
      const unsent = lastSent !== undefined && prev != null && lastSent < new Date(prev.since).getTime();
      const due = r.status === "red"
        ? !wasRed || lastSent === undefined || unsent || now.getTime() - lastSent >= DAY
        : wasRed || (prev?.status === "green" && unsent);
      const head = r.status === "red" ? "[ROUGE]" : "[OK]";
      // A failed send stays un-notified, so the next tick retries it.
      const sent = due && !muted && await notify(`${head} ${r.label} : ${r.value}${r.detail ? ` (${r.detail})` : ""}\n${link}`);
      if (sent || prev?.status !== r.status) await setState(r.key, r.status, sent);
    } catch (err) {
      console.error(`alert ${r.key}: ${err instanceof Error ? err.name : "error"}`);
    }
  }
}

function paris(d: Date): { date: string; hour: number } {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23",
  }).formatToParts(d).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) };
}

const settled = <T,>(r: PromiseSettledResult<T>) => (r.status === "fulfilled" ? r.value : undefined);

// From 09:00 Paris, once per Paris day. The day is claimed in alert_state before sending,
// so a restart never sends twice (at worst a failed send is skipped for that day).
export async function sendDigestIfDue(now = new Date()): Promise<boolean> {
  const today = paris(now);
  if (today.hour < 9) return false;
  const { rows } = await getPool().query(
    "select last_notified_at from admin_api.alert_state_v where check_key = $1", [DIGEST_KEY]);
  const last = rows[0]?.last_notified_at;
  if (last && paris(new Date(last)).date === today.date) return false;
  await setState(DIGEST_KEY, "green", true);

  const [ga, counts, inbox] = await Promise.allSettled([gaDay("yesterday"), yesterdayCounts(today.date), openInboxCount()]);
  const g = settled(ga), c = settled(counts), i = settled(inbox);
  await notify([
    `Paname Spot, résumé d'hier`,
    `Visiteurs : ${g ? g.users : "indisponible"}`,
    `Import : ${c ? `${c.published} publiés` : "indisponible"}`,
    `Enrichissement : ${c ? `${c.enriched} enrichis` : "indisponible"}`,
    `Boîte de réception : ${i ?? "indisponible"} ouverts`,
  ].join("\n"));
  return true;
}

let started = false;
let running = false;

export function startChecker(everyMs = 15 * 60_000): void {
  if (started) return;
  started = true;
  const step = (name: string, fn: () => Promise<unknown>) =>
    fn().catch((err) => console.error(`checker ${name}: ${err instanceof Error ? err.name : "error"}`));
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      await step("alerts", async () => {
        const results = await runAllChecks();
        recordTick(results);
        await applyAlerts(results);
      });
      await step("digest", () => sendDigestIfDue());
    } finally {
      running = false;
    }
  };
  setInterval(tick, everyMs).unref();
  void tick();
}
