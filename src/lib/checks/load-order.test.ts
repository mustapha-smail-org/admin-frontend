import { expect, it } from "vitest";

it("loadsWhenOneCheckIsImportedBeforeTheList", async () => {
  await import("@/lib/checks/database");
  const { CHECKS } = await import("@/lib/checks");
  expect(CHECKS.every((c) => c?.key)).toBe(true);
});
