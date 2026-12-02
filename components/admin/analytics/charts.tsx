"use client";

/**
 * Small chart pieces for the Analytics screen, in plain HTML so they follow the
 * studio's tokens in light and dark mode. Single-series charts use the action
 * green; ratings use the reserved good / needs work / poor colors, always with
 * a text label. Every chart has a table view.
 */
import { CircleAlert, CircleCheck, TriangleAlert } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/* ----------------------------------------------------------------- panel */

export function Panel({ title, description, action, children, className }: { title: string; description?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("flex min-w-0 flex-col gap-4 rounded-2xl border border-studio-line bg-studio-surface p-4 sm:p-5", className)}>
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 className="text-base font-semibold tracking-[-0.01em]">{title}</h2>
          {description && <p className="text-sm text-studio-ink-3">{description}</p>}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}

/* ------------------------------------------------------------- stat tile */

export function StatTile({ label, value, sub, badge }: { label: string; value: ReactNode; sub?: ReactNode; badge?: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-2xl border border-studio-line bg-studio-surface p-4">
      <p className="text-sm text-studio-ink-3">{label}</p>
      <p className="text-2xl font-semibold tracking-[-0.02em] text-studio-ink">{value}</p>
      {(sub || badge) && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-studio-ink-3">
          {badge}
          {sub && <span>{sub}</span>}
        </div>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- status */

export type Level = "ok" | "warn" | "bad" | "none";

const LEVEL = {
  ok: { icon: CircleCheck, label: "Healthy", cls: "bg-studio-success-soft text-studio-success" },
  warn: { icon: TriangleAlert, label: "Check", cls: "bg-studio-warn-soft text-studio-warn-ink" },
  bad: { icon: CircleAlert, label: "Problem", cls: "bg-studio-danger-soft text-studio-danger-ink" },
  none: { icon: CircleCheck, label: "No data", cls: "bg-studio-raised text-studio-ink-3" },
} as const;

/** Status chip: icon and words, never color alone. */
export function LevelChip({ level, label }: { level: Level; label?: string }) {
  const l = LEVEL[level];
  return (
    <span className={cn("inline-flex h-6 shrink-0 items-center gap-1.5 rounded-md px-2 text-2xs font-semibold whitespace-nowrap", l.cls)}>
      <l.icon aria-hidden className="size-3.5" strokeWidth={2} />
      {label ?? l.label}
    </span>
  );
}

export function StatusRow({ level, title, detail, value }: { level: Level; title: string; detail?: ReactNode; value?: ReactNode }) {
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-studio-line py-3 last:border-b-0">
      <LevelChip level={level} />
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="text-sm font-medium text-studio-ink">{title}</p>
        {detail && <p className="text-xs text-studio-ink-3">{detail}</p>}
      </div>
      {value && <p className="text-sm text-studio-ink-2 tabular-nums">{value}</p>}
    </li>
  );
}

/* ---------------------------------------------------------- column chart */

export type Point = { key: string; label: string; value: number };

function niceMax(max: number): number {
  if (max <= 0) return 1;
  const pow = 10 ** Math.floor(Math.log10(max));
  const n = max / pow;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
  return step * pow;
}

/**
 * One series over days. Hover or focus a day (arrow keys move) to read its value.
 * Zero days draw nothing; the axis starts at zero.
 */
export function ColumnChart({ points, format, label, height = 160, empty }: { points: Point[]; format: (n: number) => string; label: string; height?: number; empty?: string }) {
  const [active, setActive] = useState<number | null>(null);
  const id = useId();
  const total = points.reduce((a, p) => a + p.value, 0);
  const whole = points.every((p) => Number.isInteger(p.value));
  let max = niceMax(Math.max(...points.map((p) => p.value), 0));
  // Counts get whole-number ticks: the middle line must not read "2.5 visits".
  if (whole && max % 2) max = Math.max(2, Math.ceil(max / 2) * 2);
  const ticks = [max, max / 2, 0];
  const n = points.length;
  const shown = active === null ? null : points[active];

  if (total === 0) {
    return <p className="flex items-center justify-center rounded-xl bg-studio-sunken/50 text-sm text-studio-ink-3" style={{ height }}>{empty ?? "Nothing in this period yet."}</p>;
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2">
        {/* y axis */}
        <div className="relative w-10 shrink-0 text-right text-2xs text-studio-ink-3 tabular-nums" style={{ height }} aria-hidden>
          {ticks.map((t, i) => (
            <span key={i} className="absolute right-0 -translate-y-1/2" style={{ top: `${(i / 2) * 100}%` }}>
              {format(t)}
            </span>
          ))}
        </div>
        <div
          role="group"
          aria-label={`${label}. Use the arrow keys to read each day.`}
          aria-describedby={`${id}-live`}
          tabIndex={0}
          className="relative min-w-0 flex-1 rounded-sm outline-offset-4"
          style={{ height }}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") setActive((a) => Math.min(n - 1, (a ?? -1) + 1));
            else if (e.key === "ArrowLeft") setActive((a) => Math.max(0, (a ?? n) - 1));
            else if (e.key === "Home") setActive(0);
            else if (e.key === "End") setActive(n - 1);
            else return;
            e.preventDefault();
          }}
          onBlur={() => setActive(null)}
          onPointerLeave={() => setActive(null)}
        >
          {/* hairline grid */}
          {ticks.map((_, i) => (
            <div key={i} aria-hidden className={cn("absolute inset-x-0 h-px", i === 2 ? "bg-studio-line-strong" : "bg-studio-line")} style={{ top: `${(i / 2) * 100}%` }} />
          ))}
          <div className="absolute inset-0 flex items-end gap-[2px]">
            {points.map((p, i) => (
              <div key={p.key} className="flex h-full min-w-0 flex-1 items-end justify-center" onPointerEnter={() => setActive(i)}>
                {p.value > 0 && (
                  <div
                    className={cn("w-full max-w-6 rounded-t-[4px] bg-studio-action transition-opacity", active !== null && active !== i && "opacity-50")}
                    style={{ height: `${(p.value / max) * 100}%`, minHeight: 2 }}
                  />
                )}
              </div>
            ))}
          </div>
          {shown && (
            <div
              aria-hidden
              className="pointer-events-none absolute -top-2 z-10 -translate-x-1/2 -translate-y-full rounded-lg border border-studio-line bg-studio-surface px-2.5 py-1.5 text-center whitespace-nowrap shadow-[0_6px_16px_rgb(0_0_0/0.12)]"
              style={{ left: `clamp(48px, ${((active! + 0.5) / n) * 100}%, calc(100% - 48px))` }}
            >
              <p className="text-sm font-semibold text-studio-ink tabular-nums">{format(shown.value)}</p>
              <p className="text-2xs text-studio-ink-3">{shown.label}</p>
            </div>
          )}
          <p id={`${id}-live`} className="sr-only" aria-live="polite">
            {shown ? `${shown.label}: ${format(shown.value)}` : ""}
          </p>
        </div>
      </div>
      {/* x axis: first, middle, last */}
      <div className="ml-12 flex justify-between text-2xs text-studio-ink-3" aria-hidden>
        <span>{points[0]?.label}</span>
        {n > 2 && <span>{points[Math.floor(n / 2)]?.label}</span>}
        <span>{points[n - 1]?.label}</span>
      </div>
      <TableView caption={label} head={["Day", "Value"]} rows={points.map((p) => [p.label, format(p.value)])} />
    </div>
  );
}

/* ------------------------------------------------------------ rating bar */

export type Split = { good: number; ni: number; poor: number };

const RATE = [
  { key: "good", label: "Good", swatch: "bg-studio-rate-good" },
  { key: "ni", label: "Needs work", swatch: "bg-studio-rate-ni" },
  { key: "poor", label: "Poor", swatch: "bg-studio-rate-poor" },
] as const;

export function pct(part: number, whole: number): string {
  if (!whole) return "0%";
  const v = (part / whole) * 100;
  return v > 0 && v < 1 ? "<1%" : `${Math.round(v)}%`;
}

/** How visits split between good, needs work and poor: a thin bar, and the figures in words beside it. */
export function RatingBar({ split }: { split: Split }) {
  const total = split.good + split.ni + split.poor;
  if (!total) return <p className="text-xs text-studio-ink-3">No visits measured yet.</p>;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex h-2 gap-[2px] overflow-hidden rounded-full" role="img" aria-label={RATE.map((r) => `${r.label} ${pct(split[r.key], total)}`).join(", ")}>
        {RATE.map((r) => (split[r.key] > 0 ? <div key={r.key} className={cn("h-full first:rounded-l-full last:rounded-r-full", r.swatch)} style={{ width: `${(split[r.key] / total) * 100}%` }} /> : null))}
      </div>
      <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-studio-ink-2">
        {RATE.map((r) => (
          <li key={r.key} className="inline-flex items-center gap-1.5">
            <span aria-hidden className={cn("size-2 rounded-full", r.swatch)} />
            {r.label} <span className="font-semibold text-studio-ink tabular-nums">{pct(split[r.key], total)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ------------------------------------------------------------ meter list */

export type MeterRow = { key: string; label: ReactNode; value: number; display: string; hint?: string };

/** Ranked bars, one hue, largest first (the caller sorts; ordered scales keep their order). */
export function MeterList({ rows, max, empty, caption }: { rows: MeterRow[]; max?: number; empty?: string; caption: string }) {
  const top = max ?? Math.max(...rows.map((r) => r.value), 0);
  if (!rows.length || top === 0) return <p className="text-sm text-studio-ink-3">{empty ?? "Nothing yet."}</p>;
  return (
    <ul className="flex flex-col gap-3" aria-label={caption}>
      {rows.map((r) => (
        <li key={r.key} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 sm:grid-cols-[minmax(0,10rem)_minmax(0,1fr)_8rem]">
          <span className="min-w-0 truncate text-sm text-studio-ink-2" title={r.hint}>{r.label}</span>
          <span className="order-3 col-span-2 h-2 rounded-full bg-studio-raised sm:order-none sm:col-span-1">
            <span className="block h-full rounded-full bg-studio-action" style={{ width: `${Math.max(r.value > 0 ? 2 : 0, (r.value / top) * 100)}%` }} />
          </span>
          <span className="text-right text-sm font-semibold text-studio-ink tabular-nums">{r.display}</span>
        </li>
      ))}
    </ul>
  );
}

/* ------------------------------------------------------------ table view */

export function TableView({ caption, head, rows }: { caption: string; head: string[]; rows: ReactNode[][] }) {
  return (
    <details className="group text-sm">
      <summary className="inline-flex min-h-8 cursor-pointer items-center text-xs font-medium text-studio-ink-3 hover:text-studio-ink">Show as table</summary>
      <div className="mt-2 max-h-72 overflow-auto rounded-lg border border-studio-line">
        <table className="w-full text-left text-xs">
          <caption className="sr-only">{caption}</caption>
          <thead className="sticky top-0 bg-studio-raised text-studio-ink-2">
            <tr>{head.map((h) => <th key={h} scope="col" className="px-3 py-2 font-semibold">{h}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="border-t border-studio-line">
                {r.map((c, j) => <td key={j} className={cn("px-3 py-1.5", j > 0 && "tabular-nums")}>{c}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
