export type Point = { label: string; value: number };

export function LineChart({ points, label, width = 600, height = 160 }: { points: Point[]; label: string; width?: number; height?: number }) {
  const pad = 24;
  const max = Math.max(1, ...points.map((p) => p.value));
  const x = (i: number) => pad + (points.length > 1 ? (i / (points.length - 1)) * (width - 2 * pad) : 0);
  const y = (v: number) => height - pad - (v / max) * (height - 2 * pad);
  return (
    <svg role="img" aria-label={label} viewBox={`0 0 ${width} ${height}`} className="h-auto w-full">
      <line x1={pad} y1={height - pad} x2={width - pad} y2={height - pad} stroke="var(--line)" />
      <text x={2} y={pad} fontSize={10} fill="var(--muted)">{max}</text>
      <polyline points={points.map((p, i) => `${x(i)},${y(p.value)}`).join(" ")} fill="none" stroke="var(--blue)" strokeWidth={2} />
      {points.length > 0 && (
        <>
          <text x={pad} y={height - 6} fontSize={10} fill="var(--muted)">{points[0].label}</text>
          <text x={width - pad} y={height - 6} fontSize={10} textAnchor="end" fill="var(--muted)">{points[points.length - 1].label}</text>
        </>
      )}
    </svg>
  );
}
