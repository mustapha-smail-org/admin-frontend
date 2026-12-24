// Client-safe: POST JSON to our own API. Resolves to the answer, or to why it failed.
export type Failure = { failed: string };
export const isFailure = (r: object): r is Failure => "failed" in r;

export async function post<T extends object = object>(url: string, body: unknown = {}): Promise<T | Failure> {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).catch(() => undefined);
  if (res?.ok) return ((await res.json().catch(() => ({}))) ?? {}) as T;
  if (!res) return { failed: "pas de connexion" };
  if (res.status === 401) return { failed: "session expirée, reconnectez-vous" };
  if (res.status === 409) return { failed: "la mise à jour de catalog-service n’est pas encore déployée" };
  return { failed: res.status === 400 ? "valeur refusée" : "service indisponible, réessayez" };
}
