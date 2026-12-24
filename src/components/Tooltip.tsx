"use client";

import { useEffect, useRef } from "react";

// One tooltip for the whole app: any element with data-tip shows it on hover or keyboard focus.
// data-tip-side="right" places it beside the element (the folded menu).
export function Tooltip() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const tip = ref.current;
    if (!tip?.showPopover) return;
    const hide = () => { if (tip.matches(":popover-open")) tip.hidePopover(); };
    const show = (target: EventTarget | null) => {
      const el = target instanceof Element ? target.closest<HTMLElement>("[data-tip]") : null;
      hide();
      if (!el?.dataset.tip) return;
      tip.textContent = el.dataset.tip;
      tip.showPopover(); // top layer, so it also shows above dialogs
      const r = el.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight, side = el.dataset.tipSide === "right";
      const x = side ? r.right + 8 : r.left + r.width / 2 - w / 2;
      let y = side ? r.top + r.height / 2 - h / 2 : r.top - h - 7;
      if (y < 4) y = r.bottom + 7;
      tip.style.left = `${Math.max(6, Math.min(innerWidth - w - 6, x))}px`;
      tip.style.top = `${y}px`;
    };
    const over = (e: PointerEvent) => { if (e.pointerType !== "touch") show(e.target); };
    const focus = (e: FocusEvent) => { if (e.target instanceof Element && e.target.matches(":focus-visible")) show(e.target); };
    document.addEventListener("pointerover", over);
    document.addEventListener("focusin", focus);
    document.addEventListener("focusout", hide);
    document.addEventListener("click", hide);
    return () => {
      document.removeEventListener("pointerover", over);
      document.removeEventListener("focusin", focus);
      document.removeEventListener("focusout", hide);
      document.removeEventListener("click", hide);
    };
  }, []);
  // The same words are already the element's accessible name.
  return <div ref={ref} popover="manual" className="tip" aria-hidden="true" />;
}
