"use client";

import { Ban, CalendarCheck, CircleDashed, Nfc, PenLine, Reply, Send, type LucideIcon } from "lucide-react";
import { STAGE_LABEL, type Prospect, type Stage } from "@/lib/sales/shared";
import { cn } from "@/lib/utils";

const STAGE_STYLE: Record<Stage, { icon: LucideIcon; cls: string }> = {
  new: { icon: CircleDashed, cls: "bg-studio-raised text-studio-ink-2" },
  drafted: { icon: PenLine, cls: "bg-studio-warn-soft text-studio-warn-ink" },
  sent: { icon: Send, cls: "bg-studio-info-soft text-studio-info-ink" },
  replied: { icon: Reply, cls: "bg-studio-success-soft text-studio-success" },
  meeting: { icon: CalendarCheck, cls: "bg-studio-action text-studio-on-action" },
  no: { icon: Ban, cls: "bg-studio-danger-soft text-studio-danger-ink" },
};

/** Stage as icon and words, never color alone. */
export function StageChip({ stage, className }: { stage: Stage; className?: string }) {
  const s = STAGE_STYLE[stage];
  return (
    <span className={cn("inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full px-2 text-2xs font-semibold whitespace-nowrap", s.cls, className)}>
      <s.icon aria-hidden className="size-3.5" strokeWidth={2} />
      {STAGE_LABEL[stage]}
    </span>
  );
}

/** Zamboanga's vinta sail colors, as a stripe on the prospect card. Decorative. */
const VINTA = "linear-gradient(#C42A3D 0 20%, #E3A400 20% 40%, #1C7560 40% 60%, #234F8E 60% 80%, #C42A3D 80%)";

function sourceLabel(src: string): string {
  try {
    return new URL(src).hostname.replace(/^www\./, "");
  } catch {
    return "Source";
  }
}

/** The prospect as a little business card: name, category and how to reach them. */
export function ProspectCard({ p }: { p: Prospect }) {
  const rows: [string, React.ReactNode][] = [
    ["Email", p.email || "—"],
    ["Phone", p.phone ? <a key="t" href={`tel:${p.phone.replace(/[^\d+]/g, "")}`} className="underline-offset-2 hover:underline">{p.phone}</a> : "—"],
    ["Address", p.address || "—"],
    [
      "Found on",
      p.source ? (
        <a key="s" href={p.source} target="_blank" rel="noopener noreferrer" className="font-medium text-studio-action-ink underline-offset-2 hover:underline">
          {sourceLabel(p.source)}
        </a>
      ) : (
        "Added by you"
      ),
    ],
  ];
  return (
    <article className="relative overflow-hidden rounded-xl border border-studio-line bg-studio-surface py-5 pr-5 pl-8 shadow-[0_8px_24px_-12px_rgb(20_28_24/0.18)]">
      <span aria-hidden className="absolute inset-y-0 left-0 w-2" style={{ background: VINTA }} />
      <Nfc aria-hidden className="absolute top-4 right-4 size-6 text-studio-ink-3" strokeWidth={1.6} />
      <h2 className="pr-8 text-xl leading-tight font-semibold tracking-[-0.01em]">{p.name || "Unnamed business"}</h2>
      <p className="mb-3 text-sm text-studio-ink-3">{p.category}</p>
      <dl className="grid grid-cols-[5rem_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-studio-ink-3">{k}</dt>
            <dd className="[overflow-wrap:anywhere]">{v}</dd>
          </div>
        ))}
      </dl>
    </article>
  );
}
