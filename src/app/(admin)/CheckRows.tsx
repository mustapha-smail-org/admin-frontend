"use client";

import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/Icon";
import { LevelMark } from "@/components/ui";
import type { Level } from "@/lib/check-defs";

export type CheckRow = { key: string; label: string; level: Level; value: string; muted: boolean };

const Row = ({ r }: { r: CheckRow }) => (
  <Link href={`/alerts?check=${r.key}`} className="item item-link">
    <span className="flex-1 truncate">{r.label}{r.muted && <span className="text-[13px] text-muted"> (alerte coupée)</span>}</span>
    <span className="hidden max-w-[45%] truncate text-[13px] text-muted sm:block">{r.value}</span>
    <LevelMark level={r.level} /><Icon name="next" className="text-faint" />
  </Link>
);

// What needs attention first; the normal ones stay folded behind their count.
export function CheckRows({ rows }: { rows: CheckRow[] }) {
  const [all, setAll] = useState(false);
  const good = rows.filter((r) => r.level === "ok");
  return (
    <div className="list">
      {rows.filter((r) => r.level !== "ok").map((r) => <Row key={r.key} r={r} />)}
      {good.length > 0 && (
        <button type="button" className="item item-link" aria-expanded={all} onClick={() => setAll(!all)}>
          <LevelMark level="ok">{good.length > 1 ? `${good.length} contrôles normaux` : "1 contrôle normal"}</LevelMark>
          <span className="flex-1 text-end text-[13px] text-muted">{all ? "Replier" : "Déplier"}</span><Icon name="down" className="chev" />
        </button>
      )}
      {all && good.map((r) => <Row key={r.key} r={r} />)}
    </div>
  );
}
