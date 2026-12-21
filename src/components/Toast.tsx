"use client";

import { createContext, useCallback, useContext, useRef, useState } from "react";

const ToastContext = createContext<(text: string) => void>(() => {});

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [text, setText] = useState<string>();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const show = useCallback((t: string) => {
    setText(t);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setText(undefined), 3500);
  }, []);
  return (
    <ToastContext.Provider value={show}>
      {children}
      {/* Always mounted so screen readers announce each new message. */}
      <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex justify-center px-4 md:bottom-8">
        {text && (
          <div className="pointer-events-auto flex max-w-full items-center gap-4 rounded-[10px] bg-ink py-2.5 pl-4 pr-3 text-[#071A33] shadow-2xl">
            <span className="font-medium">{text}</span>
            <button onClick={() => setText(undefined)} className="min-h-8 rounded-md bg-[#071A33] px-2.5 text-sm text-ink">OK</button>
          </div>
        )}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
