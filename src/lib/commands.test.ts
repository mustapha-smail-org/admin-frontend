import { describe, expect, it } from "vitest";
import { commands, filterCommands, isActive, MAIN, NAV, sequenceHref } from "@/lib/commands";

const COMMANDS = commands("2026-12-24");

describe("commands", () => {
  it("filtersIgnoringAccentsAndCase", () => {
    expect(filterCommands(COMMANDS, "heures CALMES").map((c) => c.id)).toEqual(["go:quiet"]);
    expect(filterCommands(COMMANDS, "audience reglages")).toEqual([]);
    expect(filterCommands(COMMANDS, "evenements a corriger").map((c) => c.id)).toEqual(["go:problems"]);
    expect(filterCommands(COMMANDS, "  ")).toHaveLength(COMMANDS.length);
    expect(filterCommands(COMMANDS, "zzz")).toEqual([]);
  });

  it("goSequenceOpensScreens", () => {
    expect(sequenceHref("g", "c")).toBe("/catalog");
    expect(sequenceHref("g", "O")).toBe("/");
    expect(sequenceHref("g", "l")).toBe("/alerts");
    expect(new Set(NAV.map((n) => n.key)).size).toBe(NAV.length);
    expect(MAIN.every((h) => NAV.some((n) => n.href === h))).toBe(true);
    expect(sequenceHref("x", "c")).toBeUndefined();
    expect(sequenceHref("g", "z")).toBeUndefined();
  });

  it("marksActiveScreen", () => {
    expect(isActive("/", "/")).toBe(true);
    expect(isActive("/inbox/report/3", "/inbox")).toBe(true);
    expect(isActive("/inboxes", "/inbox")).toBe(false);
    expect(isActive("/catalog", "/")).toBe(false);
  });
});
