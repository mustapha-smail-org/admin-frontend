// Why an outside service did not answer, precise enough to say how to fix it.
export type Reason = "config" | "auth" | "disabled" | "denied" | "quota" | "down";
export const REASON_TEXT: Record<Reason, string> = {
  config: "Réglage absent ou invalide sur le serveur",
  auth: "Clé refusée",
  disabled: "API désactivée chez Google",
  denied: "Accès refusé à cette propriété",
  quota: "Quota dépassé, réessayez plus tard",
  down: "Ne répond pas",
};

export class SourceError extends Error {
  constructor(message: string, readonly reason: Reason) { super(message); this.name = "SourceError"; }
}

type GoogleBody = { error?: { message?: string; status?: string; errors?: { reason?: string }[]; details?: { reason?: string }[] } };

// "API disabled" and "no access to the property" are both 403; only the body tells them apart.
export async function googleError(api: string, res: Response): Promise<SourceError> {
  const { error } = ((await res.json().catch(() => undefined)) ?? {}) as GoogleBody;
  const reasons = [...(error?.details ?? []), ...(error?.errors ?? [])].map((x) => x.reason);
  let reason: Reason = "down";
  if (reasons.includes("SERVICE_DISABLED") || reasons.includes("accessNotConfigured")) reason = "disabled";
  else if (res.status === 429 || reasons.some((r) => /quota|rateLimit/i.test(r ?? ""))) reason = "quota";
  else if (res.status === 403) reason = "denied";
  else if (res.status === 401) reason = "auth";
  return new SourceError(`${api} ${res.status}`, reason);
}

export function reasonOf(err: unknown): Reason {
  if (err instanceof SourceError) return err.reason;
  const text = err instanceof Error ? err.message : "";
  if (/not set|not valid JSON|service-account JSON/.test(text)) return "config";
  return /invalid_grant|no access token|DECODER/.test(text) ? "auth" : "down";
}
