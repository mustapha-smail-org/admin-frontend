import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_NOTIF, type NotifSettings } from "@/lib/admin-settings";
import { DEFAULT_CHECKS, type ChecksSettings, type Level } from "@/lib/check-defs";

type Row = { check_key: string; status: string; since: Date; last_notified_at: Date | null; muted_until: Date | null };
const state = new Map<string, Row>();
let clock = new Date();
const notify = vi.fn(async (text: string, chat?: string) => { void text; void chat; return true; });
const settings = vi.fn();
const newMessages = vi.fn();
const lastRun = vi.fn();
const measure = vi.fn();

vi.mock("@/lib/telegram", () => ({ notify: (t: string, c?: string) => notify(t, c) }));
vi.mock("@/lib/settings-db", () => ({ loadAdminSettings: settings }));
vi.mock("@/lib/rules", async (orig) => ({ triggered: (await orig<typeof import("@/lib/rules")>()).triggered, measure }));
vi.mock("@/lib/gsc", () => ({}));
vi.mock("@/lib/ga", () => ({ gaDay: async () => ({ users: 41, views: 120, topSource: "facebook.com" }) }));
vi.mock("@/lib/ops", () => ({
  yesterdayCounts: async () => ({ published: 3156, enriched: 12 }), openInboxCount: async () => 3, newMessages, lastRun,
  alertStates: async () => [...state.values()].map((r) => ({ ...r })),
}));
vi.mock("@/lib/checks", async (orig) => ({ ...(await orig<typeof import("@/lib/checks")>()), runAllChecks: async () => ({ mapTiles: { values: {}, fail: "clé requise" } }) }));
vi.mock("@/lib/db", () => ({
  getPool: () => ({
    query: async (sql: string, params: unknown[] = []) => {
      if (!sql.includes("set_alert_state")) throw new Error(`unexpected sql ${sql}`);
      const [key, status, , notified] = params as [string, string, string, boolean];
      const prev = state.get(key);
      state.set(key, {
        check_key: key, status, since: prev?.status === status ? prev.since : clock,
        muted_until: prev?.muted_until ?? null, last_notified_at: notified ? clock : prev?.last_notified_at ?? null,
      });
      return { rows: [] };
    },
  }),
}));

const { applyAlerts, decisions, notifyLogin, runChecks, sendDigestIfDue, sendNews } = await import("@/lib/alerting");

const H = 3_600_000, MIN = 60_000;
const T0 = Date.UTC(2026, 11, 1, 10); // 11:00 in Paris
let checks: ChecksSettings, notif: NotifSettings;
const set = (n: Partial<NotifSettings>) => { notif = { ...notif, ...n }; };
async function at(ms: number, level: Level) {
  clock = new Date(ms);
  await applyAlerts([{ key: "import", label: "Import", level, value: "x", bad: ["trop vieux"] }], {}, checks, notif, clock);
}
const sent = () => notify.mock.calls.map((c) => c[0]);

beforeEach(() => {
  state.clear();
  (globalThis as { __alerting?: unknown }).__alerting = undefined;
  for (const m of [notify, settings, newMessages, lastRun, measure]) m.mockClear();
  checks = { ...DEFAULT_CHECKS, confirm: 1 };
  notif = structuredClone(DEFAULT_NOTIF);
});

describe("critical alerts", () => {
  it("notifiesOnTransitionsAndEvery24h", async () => {
    await at(T0, "ok");
    expect(notify).not.toHaveBeenCalled();
    await at(T0 + 15 * MIN, "crit");
    expect(sent()[0]).toMatch(/^\[CRITIQUE\] Import : trop vieux/);
    await at(T0 + 23 * H, "crit");
    await at(T0 + 24 * H, "unknown");
    expect(notify).toHaveBeenCalledTimes(1);
    await at(T0 + 15 * MIN + 24 * H, "crit");
    expect(notify).toHaveBeenCalledTimes(2);
    await at(T0 + 25 * H, "ok");
    expect(sent()[2]).toMatch(/^\[OK\]/);
  });

  it("reminderPaceIsConfigurable", async () => {
    set({ reminder: 6 });
    await at(T0, "crit");
    await at(T0 + 6 * H, "crit");
    expect(notify).toHaveBeenCalledTimes(2);
    set({ reminder: 0 });
    await at(T0 + 90 * H, "crit");
    expect(notify).toHaveBeenCalledTimes(2);
  });

  it("oneFailureIsNotAnAlertWhenTwoAreRequired", async () => {
    checks = { ...checks, confirm: 2 };
    await at(T0, "crit");
    await at(T0 + 15 * MIN, "ok");
    await at(T0 + 30 * MIN, "crit");
    expect(notify).not.toHaveBeenCalled();
    expect(decisions()[0]).toMatchObject({ label: "Import", outcome: "pas confirmée" });
    await at(T0 + 45 * MIN, "crit");
    expect(notify).toHaveBeenCalledTimes(1);
  });

  it("switchedOffCheckClosesItsAlert", async () => {
    await at(T0, "crit");
    await at(T0 + 15 * MIN, "off");
    expect(state.get("import")?.status).toBe("green");
  });

  it("mutedCheckWaitsAndItsRecoveryIsDropped", async () => {
    state.set("import", { check_key: "import", status: "unknown", since: new Date(T0 - H), last_notified_at: null, muted_until: new Date(T0 + 2 * H) });
    await at(T0, "crit");
    await at(T0 + H, "ok");
    await at(T0 + H + 1, "crit");
    expect(notify).not.toHaveBeenCalled();
    await at(T0 + 3 * H, "crit");
    expect(notify).toHaveBeenCalledTimes(1);
  });

  it("failedSendsAreRetriedOnce", async () => {
    notify.mockResolvedValueOnce(false);
    await at(T0, "crit");
    await at(T0 + 15 * MIN, "crit");
    await at(T0 + 30 * MIN, "crit");
    expect(notify).toHaveBeenCalledTimes(2);
    notify.mockResolvedValueOnce(false);
    await at(T0 + 45 * MIN, "ok");
    await at(T0 + 60 * MIN, "ok");
    await at(T0 + 75 * MIN, "ok");
    expect(notify).toHaveBeenCalledTimes(4);
  });
});

describe("notification settings", () => {
  it("masterAndTypeSwitchesSilenceButKeepTheState", async () => {
    set({ on: false });
    await at(T0, "crit");
    set({ on: true, types: { ...notif.types, crit: false } });
    await at(T0 + 15 * MIN, "crit");
    expect(notify).not.toHaveBeenCalled();
    expect(state.get("import")?.status).toBe("red");
    expect(decisions()[0].outcome).toBe("type désactivé");
    set({ types: { ...notif.types, crit: true, back: false } });
    await at(T0 + 30 * MIN, "crit");
    await at(T0 + 45 * MIN, "ok");
    await at(T0 + 60 * MIN, "ok");
    expect(notify).toHaveBeenCalledTimes(1);
  });

  it("warningsAreOptInAndNeverDoubleACriticalAlert", async () => {
    await at(T0, "warn");
    expect(notify).not.toHaveBeenCalled();
    set({ types: { ...notif.types, warn: true } });
    await at(T0 + 15 * MIN, "warn");
    expect(sent()).toEqual([expect.stringMatching(/^\[À SURVEILLER\]/)]);
    await at(T0 + 30 * MIN, "crit");
    expect(sent()[1]).toMatch(/^\[CRITIQUE\]/);
    await at(T0 + 45 * MIN, "warn");
    expect(sent()[2]).toMatch(/^\[OK\] Import : plus critique, encore à surveiller/);
    await at(T0 + 60 * MIN, "ok");
    expect(notify).toHaveBeenCalledTimes(4);
  });

  it("eachDestinationGetsItsLevels", async () => {
    const dest = (id: string, chat: string, level: "all" | "critical" | "digest", on = true) => ({ id, name: id, chat, level, on });
    set({ types: { ...notif.types, warn: true }, destinations: [dest("a", "", "all"), dest("b", "-10012345", "critical"), dest("c", "77777", "digest"), dest("d", "88888", "all", false)] });
    await at(T0, "warn");
    expect(notify.mock.calls.map((c) => c[1])).toEqual([""]);
    notify.mockClear();
    await at(T0 + 15 * MIN, "crit");
    expect(notify.mock.calls.map((c) => c[1])).toEqual(["", "-10012345"]);
    notify.mockClear();
    clock = new Date("2026-12-20T10:00:00Z");
    await sendDigestIfDue(notif, clock);
    expect(notify.mock.calls.map((c) => c[1])).toEqual(["", "77777"]);
  });
});

describe("quiet hours", () => {
  const night = Date.UTC(2026, 11, 1, 23); // midnight in Paris
  const quiet = (q: Partial<NotifSettings["quiet"]> = {}) => set({ quiet: { ...notif.quiet, on: true, ...q } });

  it("criticalCanPass", async () => {
    quiet();
    await at(night, "crit");
    expect(notify).toHaveBeenCalledTimes(1);
  });

  it("heldAlertsArriveInOneRecap", async () => {
    quiet({ passCritical: false });
    await at(night, "crit");
    await at(night + H, "ok");
    await at(night + 2 * H, "crit");
    await at(night + 3 * H, "crit");
    expect(notify).not.toHaveBeenCalled();
    await at(night + 8 * H, "crit"); // 08:00 in Paris
    expect(notify).toHaveBeenCalledTimes(1);
    expect(sent()[0]).toMatch(/^Récapitulatif[^]*00:00 \[CRITIQUE\][^]*01:00 \[OK\][^]*02:00 \[CRITIQUE\][^]*Toujours en cours :\n\[CRITIQUE\]/);
    await at(night + 9 * H, "crit");
    expect(notify).toHaveBeenCalledTimes(1);
  });

  it("withoutRecapOnlyWhatIsStillWrongIsSent", async () => {
    quiet({ passCritical: false, recap: false });
    await at(night, "crit");
    await at(night + H, "ok");
    await at(night + 8 * H, "ok");
    expect(notify).not.toHaveBeenCalled();
    await at(night + 24 * H, "crit");
    await at(night + 32 * H, "crit");
    expect(sent()).toEqual([expect.stringMatching(/^\[CRITIQUE\]/)]);
  });
});

describe("custom rules", () => {
  it("alertOnceThenOnRecoveryAndIgnoreUnreadableFigures", async () => {
    set({ rules: [{ id: "r1", metric: "visitors", op: "drop", value: 40, on: true }, { id: "r2", metric: "live", op: "below", value: 1, on: false }] });
    const run = async (h: number) => { clock = new Date(T0 + h * H); await applyAlerts([], {}, checks, notif, clock); };
    measure.mockResolvedValue({ value: 5, base: 10 });
    await run(0);
    await run(1);
    expect(sent()).toEqual([expect.stringContaining("[À SURVEILLER] Visiteurs par jour baisse de plus de 40 % (actuellement 5, moyenne 10)")]);
    measure.mockRejectedValueOnce(new Error("GA down"));
    await run(2);
    expect(state.get("rule:r1")?.status).toBe("red");
    measure.mockResolvedValue({ value: 10, base: 10 });
    await run(3);
    expect(sent()[1]).toMatch(/^\[OK\]/);
  });
});

describe("news", () => {
  it("startsFromNowThenAnnouncesNewReportsOnce", async () => {
    newMessages.mockResolvedValue([]);
    clock = new Date(T0);
    await sendNews(notif, clock);
    expect(newMessages).not.toHaveBeenCalled();
    newMessages.mockResolvedValueOnce([{ id: "2", type: "EVENT_CANCELLED", event_title: "Bal" }, { id: "1", type: "BROKEN_LINK", event_title: null }]);
    clock = new Date(T0 + 15 * MIN);
    await sendNews(notif, clock);
    expect(newMessages).toHaveBeenCalledWith("report", new Date(T0));
    expect(sent()[0]).toMatch(/^2 nouveaux signalements : Annulé, « Bal »/);
    await sendNews(notif, new Date(T0 + 30 * MIN));
    expect(newMessages).toHaveBeenLastCalledWith("report", new Date(T0 + 15 * MIN));
    expect(notify).toHaveBeenCalledTimes(1);
  });

  it("importAndFeedbackAreOptInAndQuietHoursHoldThem", async () => {
    set({ types: { ...notif.types, report: false, feedback: true, import: true } });
    clock = new Date(T0);
    await sendNews(notif, clock);
    newMessages.mockResolvedValue([{ id: "1", type: "BUG", event_title: null }]);
    lastRun.mockResolvedValue({ finished_at: new Date(T0 + MIN), counts: { published: 12 } });
    clock = new Date(T0 + 13 * H); // midnight
    set({ quiet: { ...notif.quiet, on: true } });
    await sendNews(notif, clock);
    expect(notify).not.toHaveBeenCalled();
    clock = new Date(T0 + 21 * H);
    await sendNews(notif, clock);
    expect(sent()).toEqual([expect.stringContaining("Nouvel avis : Bug"), "Import paris.fr terminé : 12 publiés"]);
  });
});

describe("digest and login", () => {
  it("digestSentOncePerParisDayAtTheChosenHour", async () => {
    const run = async (iso: string) => { clock = new Date(iso); return sendDigestIfDue(notif, clock); };
    expect(await run("2026-12-20T07:59:00Z")).toBe(false);
    expect(await run("2026-12-20T08:00:00Z")).toBe(true);
    expect(sent()[0]).toContain("41");
    expect(await run("2026-12-20T22:59:00Z")).toBe(false);
    expect(await run("2026-12-20T23:30:00Z")).toBe(false); // next Paris day, before 09:00
    set({ digest: { on: true, hour: 7 } });
    expect(await run("2026-12-21T06:10:00Z")).toBe(true);
    set({ digest: { on: false, hour: 7 } });
    expect(await run("2026-12-22T09:00:00Z")).toBe(false);
  });

  it("loginIgnoresQuietHoursAndUnreadableSettings", async () => {
    settings.mockRejectedValueOnce(new Error("db down"));
    await notifyLogin("Nouvelle connexion");
    expect(notify).toHaveBeenCalledTimes(1);
    settings.mockResolvedValueOnce({ notif: { ...notif, types: { ...notif.types, login: false } } });
    await notifyLogin("Nouvelle connexion");
    expect(notify).toHaveBeenCalledTimes(1);
  });
});

describe("runChecks", () => {
  it("concurrentRunsShareOneAndUnreadableSettingsSendNothing", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    settings.mockRejectedValue(new Error("db down"));
    const [a, b] = await Promise.all([runChecks(), runChecks()]);
    expect(a).toBe(b);
    expect(a).toMatchObject([{ key: "mapTiles", level: "crit" }]);
    expect(notify).not.toHaveBeenCalled();
    settings.mockResolvedValue({ checks, notif });
    await runChecks();
    expect(sent()[0]).toContain("Fonds de carte : clé requise");
  });
});
