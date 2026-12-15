"use client";

import { ArrowRight, CircleCheck, Clock } from "lucide-react";
import { useId, useState, type CSSProperties, type FormEvent } from "react";
import { INQUIRY_LOCAL_KEY, type Inquiry } from "@/lib/inquiries";
import { isFirebaseMode } from "@/lib/services/mode";
import { cn } from "@/lib/utils";
import { useCard } from "./context";
import { useLabels } from "./labels";
import { SectionHeading, T, type Tone } from "./sections";

type State = { kind: "idle" } | { kind: "sending" } | { kind: "sent" } | { kind: "error"; message: string } | { kind: "preview" };

/**
 * The card's contact form (Details > Contact form). Posts to /api/inquiries with the card's
 * slug; the server checks the published card still has the form on, then emails the owner and
 * keeps a copy in Studio > Messages. Previews never send.
 */
export function InquiryFormBlock({
  tone,
  className,
  title,
  primary,
  buttonClassName,
}: {
  tone: Tone;
  className?: string;
  title?: string;
  /** Use the brand's primary button even on the surface (e.g. Hyacinth Executive's red CTA). */
  primary?: boolean;
  buttonClassName?: string;
}) {
  const { bundle, mode } = useCard();
  const L = useLabels();
  const uid = useId();
  const { card } = bundle;
  const form = card.inquiryForm;
  const [state, setState] = useState<State>({ kind: "idle" });
  if (!form?.enabled) return null;

  const topics = form.topics?.filter((t) => t.trim()) ?? [];
  const topicLabel = form.topicLabel?.trim() || "Topic";
  const heading = title ?? (form.title?.trim() || L.sendMessage);
  const inert = mode === "thumbnail";

  const field = cn(
    "w-full rounded-xl border bg-transparent px-3.5 text-base placeholder:opacity-60 focus:outline-2 focus:outline-offset-1 focus:outline-c-accent",
    T[tone].line,
    T[tone].text,
  );
  const labelCls = cn("text-sm font-semibold", T[tone].text);
  const usePrimary = primary || tone === "background";
  // .cbtn-primary's outline and soft fills are drawn for the page ground; on the surface, point them at surface colors.
  const onSurface = usePrimary && tone === "surface" ? ({ "--c-on-bg": "var(--c-text)", "--c-bg": "var(--c-surface)" } as CSSProperties) : undefined;

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (mode !== "public") return setState({ kind: "preview" });
    const data = new FormData(e.currentTarget);
    const payload = {
      slug: card.slug,
      name: String(data.get("name") ?? ""),
      contact: String(data.get("contact") ?? ""),
      topic: String(data.get("topic") ?? ""),
      note: String(data.get("note") ?? ""),
      website: String(data.get("website") ?? ""),
    };
    setState({ kind: "sending" });
    try {
      const res = await fetch("/api/inquiries", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
      const body = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; stored?: string };
      if (!res.ok || !body.ok) return setState({ kind: "error", message: body.error || L.formError });
      // Demo mode has no shared database: keep it where Studio > Messages looks.
      if (body.stored === "local" && !isFirebaseMode) saveLocally(payload, card.id, card.name);
      setState({ kind: "sent" });
    } catch {
      setState({ kind: "error", message: L.formError });
    }
  }

  return (
    <section aria-labelledby={`${uid}-h`} className={cn("flex flex-col gap-4", className)}>
      <SectionHeading tone={tone} id={`${uid}-h`}>
        {heading}
      </SectionHeading>
      {/* Its own line, not beside the heading: some templates set headings too large to share a row. */}
      {form.responseNote?.trim() && (
        <p className={cn("-mt-1 inline-flex items-center gap-1.5 self-start rounded-full px-2.5 py-1 text-xs font-semibold", T[tone].tint, T[tone].text)}>
          <Clock aria-hidden className="size-3.5 text-c-accent" strokeWidth={2} />
          {form.responseNote.trim()}
        </p>
      )}
      {form.intro?.trim() && <p className={cn("max-w-[56ch] text-base leading-relaxed", T[tone].muted)}>{form.intro.trim()}</p>}

      {state.kind === "sent" ? (
        <div role="status" className={cn("flex flex-col items-start gap-3 rounded-2xl p-5", T[tone].tint)}>
          <p className={cn("inline-flex items-center gap-2 text-base font-semibold", T[tone].text)}>
            <CircleCheck aria-hidden className="size-5 text-c-accent" strokeWidth={2} />
            {L.sent}
          </p>
          <p className={cn("text-[15px]", T[tone].muted)}>{L.sentBody(card.name)}</p>
          <button type="button" onClick={() => setState({ kind: "idle" })} className={cn("-my-2 inline-flex h-11 cursor-pointer items-center text-[15px] font-semibold underline underline-offset-4", T[tone].text)}>
            {L.sendAnother}
          </button>
        </div>
      ) : (
        <form onSubmit={submit} inert={inert} className="flex flex-col gap-4">
          <div className="grid gap-4 @md:grid-cols-2">
            <label className="flex flex-col gap-1.5">
              <span className={labelCls}>{L.yourName}</span>
              <input name="name" required minLength={2} maxLength={80} autoComplete="name" className={cn(field, "h-12")} />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className={labelCls}>{L.replyTo}</span>
              <input name="contact" required maxLength={120} autoComplete="email" className={cn(field, "h-12")} />
            </label>
          </div>
          {topics.length > 0 && (
            <label className="flex flex-col gap-1.5">
              <span className={labelCls}>{topicLabel}</span>
              {/* Options get the card's colors: Windows draws the open list in the select's text color on white otherwise. */}
              <select
                name="topic"
                defaultValue=""
                className={cn(field, "h-12 cursor-pointer appearance-auto", tone === "surface" ? "[&>option]:bg-c-surface [&>option]:text-c-text" : "[&>option]:bg-c-bg [&>option]:text-c-on-bg")}
              >
                <option value="">{L.choose(topicLabel)}</option>
                {topics.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="flex flex-col gap-1.5">
            <span className={labelCls}>{L.yourMessage}</span>
            <textarea name="note" required minLength={2} maxLength={1000} rows={4} className={cn(field, "resize-y py-3 leading-relaxed")} />
          </label>
          {/* Honeypot: people never see it; bots fill it in. */}
          <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
            <label>
              Website
              <input name="website" tabIndex={-1} autoComplete="off" />
            </label>
          </div>
          {(state.kind === "error" || state.kind === "preview") && (
            <p role={state.kind === "error" ? "alert" : "status"} className={cn("text-[15px]", T[tone].text)}>
              {state.kind === "error" ? state.message : L.previewOnly}
            </p>
          )}
          <button
            type="submit"
            disabled={state.kind === "sending"}
            style={onSurface}
            className={cn("cbtn h-14 w-full cursor-pointer px-5 text-base disabled:cursor-wait disabled:opacity-70", usePrimary ? "cbtn-primary" : "cbtn-surface", buttonClassName)}
          >
            {state.kind === "sending" ? L.sending : form.buttonLabel?.trim() || L.sendMessage}
            {state.kind !== "sending" && <ArrowRight aria-hidden className="size-4" strokeWidth={2} />}
          </button>
        </form>
      )}
    </section>
  );
}

function saveLocally(p: { name: string; contact: string; topic: string; note: string }, cardId: string, cardName: string) {
  try {
    const item: Inquiry = {
      id: crypto.randomUUID(),
      name: p.name.trim(),
      contact: p.contact.trim(),
      note: p.note.trim(),
      topic: p.topic.trim() || undefined,
      cardId,
      cardName,
      seen: false,
      createdAt: new Date().toISOString(),
    };
    const prev = JSON.parse(window.localStorage.getItem(INQUIRY_LOCAL_KEY) || "[]") as Inquiry[];
    window.localStorage.setItem(INQUIRY_LOCAL_KEY, JSON.stringify([item, ...(Array.isArray(prev) ? prev : [])]));
  } catch {
    /* Storage full or blocked: the visitor still saw it send. */
  }
}
