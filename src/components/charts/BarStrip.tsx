export type Bar = { value: number; label: string; bad?: boolean };

// Small bar strip with the count under each bar; red bars mark failed runs.
export function BarStrip({ bars, title }: { bars: Bar[]; title: string }) {
  const max = Math.max(1, ...bars.map((b) => b.value));
  const w = 28, h = 36;
  return (
    <svg role="img" aria-label={title} viewBox={`0 0 ${Math.max(1, bars.length) * w} ${h + 14}`} width={Math.max(1, bars.length) * w} height={h + 14}>
      {bars.map((b, i) => {
        const bh = Math.max(2, (b.value / max) * h);
        return (
          <g key={i}>
            <title>{`${b.label} : ${b.value}`}</title>
            <rect x={i * w + 4} y={h - bh} width={w - 8} height={bh} rx={2} fill={b.bad ? "var(--red)" : "var(--blue)"} />
            <text x={i * w + w / 2} y={h + 11} textAnchor="middle" fontSize={9} fill="var(--muted)">{b.value}</text>
          </g>
        );
      })}
    </svg>
  );
}
