// Client-safe: one call per catalogue action, shared by the Catalogue and the Inbox.
export type EventAction = "hide" | "unhide" | "pin" | "unpin" | "reenrich";

export async function eventAction(id: string, action: EventAction, extra: { note?: string; until?: string } = {}): Promise<boolean> {
  const res = await fetch("/api/catalog/action", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, action, ...extra }),
  }).catch(() => undefined);
  return !!res?.ok;
}

export const DONE: Record<EventAction, string> = {
  hide: "Masqué. Le site se met à jour sous 2 min environ",
  unhide: "Remis en ligne. Le site se met à jour sous 2 min environ",
  pin: "Épinglé. Le site se met à jour sous 2 min environ",
  unpin: "Désépinglé",
  reenrich: "Ré-enrichissement demandé, au prochain passage de Gemini",
};

// The pin form's date input: end of the chosen day, at most 90 days ahead (catalog-db enforces it too).
// shortcut: fixed +01:00, so in summer the pin lasts until 00:59; use a tz library if that hour matters.
export function pinUntil(day: string, now = new Date()): string | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return undefined;
  const until = new Date(`${day}T23:59:00+01:00`);
  return until > now && until.getTime() - now.getTime() <= 90 * 86_400_000 ? until.toISOString() : undefined;
}
