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
}
