"use client";

import { useEffect, useRef, useState } from "react";
import { spanText, type Point, type Range } from "@/lib/range";
import { useRangeNav } from "./useRangeNav";

const H = 230, TOP = 12, BOTTOM = 26, LEFT = 40, RIGHT = 8;
const nf = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });

// Line chart with the previous period dashed. Dragging across it zooms into those days.
export function Chart({ points, unit, live, compare, range, before }: {
  points: Point[]; unit: string; live: boolean; compare: boolean; range: string; before: string;
}) {
  const ref = useRef<SVGSVGElement>(null);
  const [w, setW] = useState(800);
  const [hover, setHover] = useState<number>();
  const [start, setStart] = useState<number>();
  const { go, pending } = useRangeNav();

  useEffect(() => {
    const svg = ref.current;
    if (!svg) return;
    const seen = new ResizeObserver(([e]) => setW(Math.max(200, e.contentRect.width)));
    seen.observe(svg);
    return () => seen.disconnect();
  }, []);

  const n = points.length;
  const top = Math.max(4, ...points.map((p) => Math.max(p.value, compare ? p.prev ?? 0 : 0)));
  const x = (i: number) => (n < 2 ? w / 2 : LEFT + (i / (n - 1)) * (w - LEFT - RIGHT));
  const y = (v: number) => H - BOTTOM - (v / top) * (H - BOTTOM - TOP);
  const line = (pts: [number, number][]) => pts.map(([i, v]) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const now = points.map((p, i): [number, number] => [i, p.value]);
  const partial = live && n > 1; // today is not over: its segment is dotted
  const ticks = Math.min(n, w < 480 ? 3 : 6);
  const labels = Array.from({ length: ticks }, (_, j) => (ticks < 2 ? 0 : Math.round((j * (n - 1)) / (ticks - 1))));
  const days = n > 0 && points[0].from !== points[n - 1].to;

  const at = (e: React.PointerEvent) => {
    const box = e.currentTarget.getBoundingClientRect();
    return n < 2 ? 0 : Math.max(0, Math.min(n - 1, Math.round(((e.clientX - box.left - LEFT) / (box.width - LEFT - RIGHT)) * (n - 1))));
  };
  const selected = (a: number, b: number): Range => ({ from: points[Math.min(a, b)].from, to: points[Math.max(a, b)].to });
  function down(e: React.PointerEvent) {
    if (!days) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setStart(at(e));
  }
  function up(e: React.PointerEvent) {
    const end = at(e);
    if (start !== undefined && start !== end) go(selected(start, end));
    setStart(undefined);
  }

  const p = hover === undefined ? undefined : points[hover];
  const zooming = start !== undefined && hover !== undefined && start !== hover;
  let text = days ? "Glissez sur la courbe pour zoomer" : "";
  if (zooming) text = spanText(selected(start, hover));
  else if (p) text = `${p.label}${live && hover === n - 1 ? ", en cours" : ""} : ${nf.format(p.value)}${compare && p.prev !== undefined ? `, avant ${nf.format(p.prev)}` : ""}`;

  return (
    <div aria-busy={pending} className={pending ? "opacity-60" : ""}>
      <p className="min-h-5 text-end text-[13px] text-muted" aria-hidden="true">{text}</p>
      <svg ref={ref} role="img" height={H} className="block w-full cursor-crosshair touch-pan-y select-none"
        aria-label={`${unit}, ${range} : ${points.map((q) => `${q.label} ${nf.format(q.value)}`).join(", ")}`}
        onPointerDown={down} onPointerUp={up} onPointerMove={(e) => setHover(at(e))} onPointerLeave={() => setHover(undefined)} onPointerCancel={() => setStart(undefined)}>
        {[0, 0.5, 1].map((t) => (
          <g key={t}><path d={`M${LEFT} ${y(top * t)}H${w - RIGHT}`} stroke="var(--line)" /><text x="0" y={y(top * t) + 4} fill="var(--muted)" fontSize="12">{nf.format(top * t)}</text></g>
        ))}
        {n > 0 && labels.map((i, j) => (
          <text key={points[i].label} x={x(i)} y={H - 4} fill="var(--muted)" fontSize="12" textAnchor={n < 2 ? "middle" : j === 0 ? "start" : j === ticks - 1 ? "end" : "middle"}>{points[i].tick}</text>
        ))}
        {zooming && <rect x={x(Math.min(start, hover))} y={TOP} width={Math.abs(x(hover) - x(start))} height={H - BOTTOM - TOP} fill="var(--blue)" opacity=".28" />}
        {compare && <polyline points={line(points.map((q, i) => [i, q.prev ?? 0]))} fill="none" stroke="var(--faint)" strokeWidth="1.5" strokeDasharray="4 4" />}
        <polyline points={line(partial ? now.slice(0, -1) : now)} fill="none" stroke="var(--sky)" strokeWidth="2.2" strokeLinejoin="round" />
        {partial && <polyline points={line(now.slice(-2))} fill="none" stroke="var(--sky)" strokeWidth="2.2" strokeLinecap="round" strokeDasharray="1 5" />}
        {n === 1 && <circle cx={x(0)} cy={y(points[0].value)} r="5" fill="var(--sky)" />}
        {p && <g><path d={`M${x(hover!)} ${TOP}V${H - BOTTOM}`} stroke="var(--faint)" /><circle cx={x(hover!)} cy={y(p.value)} r="4.5" fill="var(--sky)" /></g>}
      </svg>
      <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-muted">
        <span className="flex items-center gap-2"><i className="w-4 border-t-2 border-sky" />{range}</span>
        {compare && <span className="flex items-center gap-2"><i className="w-4 border-t-2 border-dashed border-faint" />{before}</span>}
      </p>
    </div>
  );
}

