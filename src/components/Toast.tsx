"use client";

import { createContext, useCallback, useContext, useRef, useState } from "react";
import { Icon } from "./Icon";
import { IconButton } from "./ui";

// key: a newer message with the same key replaces the older one, whose undo would be out of date.
type Options = { undo?: () => void; bad?: boolean; key?: string };
type Item = Options & { id: number; text: string };
const ToastContext = createContext<(text: string, options?: Options) => void>(() => {});

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<Item[]>([]);
  const next = useRef(0);
  const close = useCallback((id: number) => setItems((l) => l.filter((x) => x.id !== id)), []);
  const show = useCallback((text: string, options: Options = {}) => {
    const id = next.current++;
    setItems((l) => [...l.filter((x) => !options.key || x.key !== options.key).slice(-2), { id, text, ...options }]);
    setTimeout(() => close(id), options.undo || options.bad ? 8000 : 4500);
  }, [close]);
  return (
    <ToastContext.Provider value={show}>
      {children}
      {/* Always mounted so screen readers announce each new message. */}
      <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-[calc(76px+env(safe-area-inset-bottom))] z-50 flex flex-col gap-2 md:left-auto md:right-5 md:bottom-5 md:w-[380px]">
        {items.map((t) => (
          <div key={t.id} className="toast">
            <Icon name={t.bad ? "crit" : "check"} className={t.bad ? "text-crit" : "text-ok"} />
            <span className="flex-1">{t.text}</span>
            {t.undo && <button type="button" className="btn btn-quiet text-ink" onClick={() => { t.undo?.(); close(t.id); }}>Annuler</button>}
            <IconButton icon="x" label="Fermer ce message" className="btn-quiet" onClick={() => close(t.id)} />
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
