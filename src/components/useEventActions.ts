"use client";

import { useState } from "react";
import { DONE, eventAction, type EventAction } from "@/lib/event-action";
import { useToast } from "./Toast";

type Extra = { note?: string; until?: string };
type Undo = [EventAction, Extra?];

// Catalogue actions with their message, and "Annuler" when they can be reversed.
export function useEventActions(onChanged: () => void) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  async function run(id: string, action: EventAction, extra?: Extra, undo?: Undo): Promise<boolean> {
    setBusy(true);
    const ok = await eventAction(id, action, extra);
    setBusy(false);
    if (!ok) { toast("Rien n’a changé : le service n’a pas répondu, réessayez", { bad: true }); return false; }
    toast(DONE[action], { undo: undo && (() => void run(id, ...undo)) });
    onChanged();
    return true;
  }
  return { busy, run };
}
