"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { paris, rangeQuery, type Range } from "@/lib/range";

// The URL holds the period, the source and the comparison, so a view can be reopened or sent.
export function useRangeNav() {
  const router = useRouter(), pathname = usePathname(), params = useSearchParams();
  const [pending, start] = useTransition();

  const push = (query: URLSearchParams) => start(() => router.push(`${pathname}?${query}`, { scroll: false }));
  const keep = () => new URLSearchParams([...params].filter(([k]) => k === "tab" || k === "cmp"));
  return {
    pending,
    go(r: Range) {
      const q = new URLSearchParams(rangeQuery(r, paris().date));
      keep().forEach((v, k) => q.set(k, v));
      push(q);
    },
    set(key: "tab" | "cmp", value?: string) {
      const q = new URLSearchParams(params);
      if (value) q.set(key, value); else q.delete(key);
      push(q);
    },
    refresh: () => start(() => router.refresh()),
  };
}
