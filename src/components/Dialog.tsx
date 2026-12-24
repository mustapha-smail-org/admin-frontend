"use client";

import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { IconButton } from "./ui";

// Native modal dialog: the browser traps focus, closes on Échap and gives focus back.
export function Dialog({ title, onClose, children, kind = "", bare, style }: {
  title: string; onClose: () => void; children: ReactNode; kind?: "" | "palette" | "popover"; bare?: boolean; style?: CSSProperties;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const d = ref.current;
    d?.showModal();
    const first = d?.querySelector<HTMLElement>("[data-first]") ?? d?.querySelector<HTMLElement>("[data-body] :is(input, select, button)");
    first?.focus();
    first?.scrollIntoView({ block: "center" });
    // The dialog's own box is fully covered by its content, so a click on it is a click on the backdrop.
    const onBackdrop = (e: MouseEvent) => { if (e.target === d) d?.close(); };
    d?.addEventListener("click", onBackdrop);
    return () => { d?.removeEventListener("click", onBackdrop); d?.close(); };
  }, []);
  return (
    <dialog ref={ref} aria-label={title} className={`layer ${kind}`} style={style}
      onClose={() => ref.current?.open === false && onClose()}>
      {bare ? <div data-body>{children}</div> : (
        <div>
          <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
            <h2 className="truncate">{title}</h2>
            <IconButton icon="x" label="Fermer" className="btn-quiet" onClick={onClose} />
          </div>
          <div data-body className="p-4">{children}</div>
        </div>
      )}
    </dialog>
  );
}
