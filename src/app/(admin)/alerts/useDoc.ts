"use client";

import { useRef, useState } from "react";
import { useToast } from "@/components/Toast";
import { isFailure, post } from "@/lib/client-api";
import type { DocName } from "@/lib/settings-db";

// One settings document: shown at once, saved behind, put back if the save fails.
export function useDoc<T>(name: DocName, initial: T) {
  const toast = useToast();
  const [doc, setDoc] = useState(initial);
  const saved = useRef(initial);
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  function save(next: T, message: string, undoable = true): Promise<boolean> {
    setDoc(next);
    // One save at a time, in order: the last click wins.
    const done = queue.current.then(async () => {
      const before = saved.current;
      const r = await post("/api/settings/doc", { name, value: next });
      if (isFailure(r)) {
        setDoc((d) => (d === next ? before : d));
        toast(`Non enregistré : ${r.failed}`, { bad: true });
        return false;
      }
      saved.current = next;
      toast(message, { key: name, undo: undoable ? () => void save(before, "Réglage précédent rétabli", false) : undefined });
      return true;
    });
    queue.current = done;
    return done;
  }
  return { doc, save };
}
