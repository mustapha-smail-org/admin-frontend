import { describe, expect, it, vi } from "vitest";

const query = vi.fn();
vi.mock("@/lib/db", () => ({ getPool: () => ({ query }) }));
const { auditText, recentActivity, runText } = await import("@/lib/activity");

const at = new Date("2026-12-21T09:00:00Z");
const audit = (action: string, target: string, details: Record<string, unknown>, title: string | null = null) => ({ at, actor: "mustapha", action, target, title, details });

describe("activity", () => {
  it("describesAdminActionsInFrench", () => {
    expect(auditText(audit("set_event_hidden", "e1", { hidden: true, note: "annulé" }, "Bal swing")).text).toBe("Masqué « Bal swing » : annulé");
    expect(auditText(audit("set_event_hidden", "e1", { hidden: false }, null)).text).toBe("Remis en ligne « e1 »");
    expect(auditText(audit("set_alert_state", "mapTiles", { from: "green", to: "red" }))).toMatchObject({ tone: "bad", text: "Fonds de carte : critique" });
    expect(auditText(audit("set_alert_state", "server:warn", { to: "red" })).text).toBe("Serveur : à surveiller");
    expect(auditText(audit("set_alert_state", "rule:a1", { to: "red" })).text).toBe("Alerte perso : déclenchée");
    expect(auditText(audit("set_alert_state", "server", { to: "green" })).text).toBe("Serveur : retour à la normale");
    expect(auditText(audit("set_runtime_config", "admin.checks", { from: "{}", to: "{}" })).text).toBe("Seuils des contrôles modifiés");
    expect(auditText(audit("set_report_status", "7", { status: "RESOLVED" })).text).toBe("Signalement #7 : résolu");
    expect(auditText(audit("set_runtime_config", "enrichment.interval", { from: "PT5M", to: "PT10M" })).text).toBe("Réglage enrichment.interval : PT5M → PT10M");
  });

  it("describesRuns", () => {
    expect(runText({ started_at: at, job: "INGESTION", status: "SUCCESS", counts: { published: 3156 } }).text).toBe("Import paris.fr : 3156 publiés");
    expect(runText({ started_at: at, job: "ENRICHMENT", status: "FAILED", counts: null }).tone).toBe("bad");
  });

  it("mergesNewestFirst", async () => {
    query
      .mockResolvedValueOnce({ rows: [audit("request_reenrich", "e5", {}, "Cinéma")] })
      .mockResolvedValueOnce({ rows: [{ started_at: new Date("2026-12-21T10:00:00Z"), job: "INGESTION", status: "SUCCESS", counts: { published: 1 } }] });
    const list = await recentActivity(8);
    expect(list.map((a) => a.text)).toEqual(["Import paris.fr : 1 publiés", "Ré-enrichissement demandé pour « Cinéma »"]);
  });
});
