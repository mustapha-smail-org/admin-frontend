import { describe, expect, it } from "vitest";
import { COMMANDS, filterCommands, isActive, sequenceHref } from "@/lib/commands";

describe("commands", () => {
  it("filtersIgnoringAccentsAndCase", () => {
    expect(filterCommands(COMMANDS, "reglages alertes").map((c) => c.id)).toEqual(["go:alerts"]);
    expect(filterCommands(COMMANDS, "BOITE").map((c) => c.id)).toEqual(["go:/inbox"]);
    expect(filterCommands(COMMANDS, "  ")).toHaveLength(COMMANDS.length);
    expect(filterCommands(COMMANDS, "zzz")).toEqual([]);
  });

  it("goSequenceOpensScreens", () => {
    expect(sequenceHref("g", "c")).toBe("/catalog");
    expect(sequenceHref("g", "O")).toBe("/");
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
