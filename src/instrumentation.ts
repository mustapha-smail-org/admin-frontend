export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { assertStartupConfig } = await import("@/lib/config");
  try {
    assertStartupConfig(process.env);
  } catch (err) {
    // Next only logs a failing register(); exit so a misconfigured container never serves.
    console.error(`startup: ${(err as Error).message}`);
    process.exit(1);
  }
  // shortcut: single container only; move to a host timer if admin ever runs replicated.
  if (process.env.ADMIN_CHECKER !== "off" && process.env.NEXT_PHASE !== "phase-production-build") {
    const { startChecker } = await import("@/lib/alerting");
    startChecker();
  }
}
