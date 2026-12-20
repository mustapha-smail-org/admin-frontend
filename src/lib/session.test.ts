import { describe, expect, it } from "vitest";
import { createSessionToken, verifySessionToken } from "@/lib/session";

const SECRET = "x".repeat(32);

describe("session token", () => {
  it("round-trips a fresh token", () => {
    expect(verifySessionToken(createSessionToken(SECRET, "1"), SECRET, "1")).toBe(true);
  });

  it("sessionInvalidAfterGenerationBump", () => {
    const token = createSessionToken(SECRET, "1");
    expect(verifySessionToken(token, SECRET, "2")).toBe(false);
  });

  it("rejects another secret, a tampered payload, expiry and junk", () => {
    const token = createSessionToken(SECRET, "1");
    expect(verifySessionToken(token, "y".repeat(32), "1")).toBe(false);
    const forged = Buffer.from(JSON.stringify({ exp: 9e12, gen: "1" })).toString("base64url");
    expect(verifySessionToken(`${forged}.${token.split(".")[1]}`, SECRET, "1")).toBe(false);
    expect(verifySessionToken(createSessionToken(SECRET, "1", Date.now() - 13 * 3600_000), SECRET, "1")).toBe(false);
    for (const junk of [undefined, "", "a", "a.b", "a.b.c"]) expect(verifySessionToken(junk, SECRET, "1")).toBe(false);
  });

  it("refuses a short secret", () => {
    const short = "short";
    expect(() => createSessionToken(short, "1")).toThrow();
    expect(verifySessionToken("a.b", short, "1")).toBe(false);
  });
});
