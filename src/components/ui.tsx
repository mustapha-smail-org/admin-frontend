"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";
import { LEVEL_NAME, type Level } from "@/lib/check-defs";
import { Icon, type IconName } from "./Icon";
import { useStored } from "./useStored";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement>;

// Icon-only button: its name is read aloud and shown on hover or keyboard focus.
export function IconButton({ icon, label, className = "", busy, ...rest }: { icon: IconName; label: string; busy?: boolean } & ButtonProps) {
  return (
    <button type="button" aria-label={label} data-tip={label} className={`btn btn-icon ${className}`} {...rest}>
      <Icon name={icon} className={busy ? "spin" : ""} />
    </button>
  );
}

export function Switch({ on, label, onChange, disabled }: { on: boolean; label: string; onChange: (on: boolean) => void; disabled?: boolean }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} className="switch" onClick={() => onChange(!on)} />;
}

export function Tabs<K extends string>({ tabs, current, onChange, label }: { tabs: [K, ReactNode][]; current: K; onChange: (k: K) => void; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="tabs">
      {tabs.map(([k, text]) => <button key={k} type="button" role="tab" aria-selected={k === current} onClick={() => onChange(k)}>{text}</button>)}
    </div>
  );
}

export function Select<V extends string | number>({ label, value, options, onChange, hideLabel }: {
  label: string; value: V; options: readonly (readonly [V, string])[]; onChange: (v: V) => void; hideLabel?: boolean;
}) {
  return (
    <label className="lbl flex-1">
      <span className={hideLabel ? "sr-only" : ""}>{label}</span>
      <select className="fld" value={value} onChange={(e) => onChange(options.find(([v]) => String(v) === e.target.value)![0])}>
        {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
      </select>
    </label>
  );
}

const LEVELS: Record<Level, [IconName, string]> = {
  ok: ["check", "text-ok"], warn: ["warn", "text-warn"], crit: ["crit", "text-crit"], unknown: ["clock", "text-muted"], off: ["off", "text-muted"],
};
// Always an icon and a word: colour never carries the status alone.
export function LevelMark({ level, children }: { level: Level; children?: ReactNode }) {
  const [icon, color] = LEVELS[level];
  return <span className={`level ${color}`}><Icon name={icon} />{children ?? LEVEL_NAME[level]}</span>;
}

export function PageHead({ title, text, children }: { title: string; text?: string; children?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex flex-col gap-2"><h1>{title}</h1>{text && <p className="text-muted">{text}</p>}</div>
      {children}
    </header>
  );
}

export function Empty({ icon, title, text, children }: { icon: IconName; title: string; text: string; children?: ReactNode }) {
  return <div className="empty"><Icon name={icon} /><h2>{title}</h2><p className="text-muted">{text}</p>{children}</div>;
}

// A titled block that folds; the browser remembers it.
export function Section({ id, title, action, children, level: Heading = "h2" }: { id: string; title: string; action?: ReactNode; children: ReactNode; level?: "h2" | "h3" }) {
  const [state, setState] = useStored(`fold:${id}`, "open");
  const open = state === "open";
  return (
    <section className="flex flex-col gap-2">
      <div className="flex min-h-9 items-center justify-between gap-2">
        <Heading>
          <button type="button" className="fold" aria-expanded={open} onClick={() => setState(open ? "shut" : "open")}>
            <Icon name="down" className="chev" />{title}
          </button>
        </Heading>
        {action}
      </div>
      {open && children}
    </section>
  );
}
