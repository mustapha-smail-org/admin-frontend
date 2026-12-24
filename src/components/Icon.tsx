// One stroke, 24 px grid.
const PATHS = {
  panel: "M4 5h16v14H4zM9 5v14",
  zoom: "M10 4a6 6 0 1 0 0 12 6 6 0 0 0 0-12M20 20l-5.5-5.5M7.5 10h5",
  cal: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4",
  home: "M3 11 12 4l9 7M5 10v10h14V10",
  chart: "M4 20V11M10 20V4M16 20v-7M21 20H3",
  grid: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  inbox: "M3 13h5l2 3h4l2-3h5M5 5h14l2 8v6H3v-6z",
  bell: "M6 9a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7M10 20h4",
  plug: "M9 3v5M15 3v5M6 8h12v3a6 6 0 0 1-12 0zM12 17v4",
  cog: "M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4",
  search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14M20 20l-4-4",
  eyeoff: "M3 3l18 18M10 6c5-1 9 3 11 6-1 1-2 3-4 4M6 8c-2 1-3 3-4 4 2 3 6 7 12 6",
  eye: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6",
  pin: "M9 4h6l-1 6 4 4H6l4-4zM12 14v7",
  spark: "M12 3l2 6 6 3-6 3-2 6-2-6-6-3 6-3z",
  more: "M4.5 12a1 1 0 1 0 2 0 1 1 0 1 0-2 0M11 12a1 1 0 1 0 2 0 1 1 0 1 0-2 0M17.5 12a1 1 0 1 0 2 0 1 1 0 1 0-2 0",
  x: "M6 6l12 12M18 6 6 18",
  check: "M5 12l5 5 9-11",
  warn: "M12 4 2.5 20h19zM12 10v4M12 17h.01",
  crit: "M8 3h8l5 5v8l-5 5H8l-5-5V8zM12 8v5M12 16h.01",
  off: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M8 12h8",
  mute: "M6 9a6 6 0 0 1 9-5M18 10c0 5 2 6 2 6H9M4 16s2-1 2-7M10 20h4M3 3l18 18",
  send: "M21 3 10 14M21 3l-7 18-4-7-7-4z",
  refresh: "M20 11a8 8 0 0 0-14-5L4 8M4 4v4h4M4 13a8 8 0 0 0 14 5l2-2M20 20v-4h-4",
  back: "M15 5l-7 7 7 7",
  next: "M9 5l7 7-7 7",
  down: "M5 9l7 7 7-7",
  list: "M4 6h16M4 12h16M4 18h16",
  plus: "M12 5v14M5 12h14",
  out: "M14 4h6v6M20 4l-9 9M18 14v6H4V6h6",
  copy: "M9 9h11v11H9zM5 15H4V4h11v1",
  exit: "M10 4H4v16h6M15 8l4 4-4 4M19 12H9",
  trash: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13",
  moon: "M20 14A8 8 0 0 1 10 4a8 8 0 1 0 10 10",
  key: "M3 6h18v12H3zM7 10h.01M11 10h.01M15 10h.01M8 14h8",
  clock: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 7v5l3 2",
  flag: "M5 21V4h13l-3 4 3 4H5",
} as const;
export type IconName = keyof typeof PATHS;

export const Icon = ({ name, className = "" }: { name: IconName; className?: string }) => (
  <svg className={`ic ${className}`} viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[name]} /></svg>
);

export const Logo = ({ size = 27 }: { size?: number }) => (
  <svg width={(size * 26) / 30} height={size} viewBox="0 0 26 30" aria-hidden="true" className="flex-none">
    <path d="M13 1C6.4 1 1 6.3 1 12.8 1 21.2 13 29 13 29s12-7.8 12-16.2C25 6.3 19.6 1 13 1Z" fill="#F2384A" />
    <path d="M13 6.4 9.2 18.2h7.6L13 6.4Z" fill="#F8F6F1" />
    <path d="M10.4 14.5h5.2" stroke="#F2384A" strokeWidth="1.1" />
    <circle cx="13" cy="18.6" r="1.15" fill="#F8F6F1" />
  </svg>
);
