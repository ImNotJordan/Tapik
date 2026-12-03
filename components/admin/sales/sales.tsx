"use client";

/**
 * Sales (Tapik Studio): Zamboanga City outreach. Claude drafts the subject and
 * email for each prospect; the admin reads, edits and approves. Approving sends
 * exactly what's in the boxes, from the sender address, to that one prospect.
 *
 * Ported from the "Tapik sales agent" page: same stages, review queue, bulk
 * pitch writing, mail-merge export and Do not contact; the data now lives in
 * Tapik's Firestore and the email goes out through Resend on the server.
 */
import { ArrowLeft, Copy, Download, ExternalLink, Mail, Settings2, Sparkles, UserPlus } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CONTACTED,
  EMPTY_SENDER,
  PITCH_BATCH,
  STAGES,
  STAGE_LABEL,
  canApprove,
  gmailUrl,
  mailMergeCsv,
  nameKey,
  validEmail,
  type Prospect,
  type SalesOverview,
  type SenderDetails,
  type Stage,
} from "@/lib/sales/shared";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { PageHeader } from "@/components/admin/studio-shell";
import { salesApi } from "./api";
import { AddProspectsDialog, MarkSentDialog, SenderDialog } from "./dialogs";
import { ProspectCard, StageChip } from "./parts";

type Edits = Partial<Pick<Prospect, "subject" | "body" | "notes">>;
type Field = keyof Edits;

const sortProspects = (list: Prospect[]) => [...list].sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));

export function Sales() {
  const toast = useToast();
  const [prospects, setProspects] = useState<Prospect[]>([]);
  const [sender, setSender] = useState<SenderDetails>(EMPTY_SENDER);
  const [ready, setReady] = useState<SalesOverview["ready"]>({ ai: false, email: false });
  const [loadState, setLoadState] = useState<"loading" | "ok" | string>("loading");

  const [q, setQ] = useState("");
  const [cat, setCat] = useState("all");
  const [st, setSt] = useState<Stage | "all">("all");
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [activeId, setActiveId] = useState<string | null>(null);
  const [sheet, setSheet] = useState(false);
  const [edits, setEdits] = useState<Record<string, Edits>>({});
  const [busy, setBusy] = useState("");
  const [sending, setSending] = useState(false);
  const [saveNote, setSaveNote] = useState("");
  const [dlg, setDlg] = useState<"add" | "sender" | null>(null);
  const [pendingSent, setPendingSent] = useState<string[]>([]);
  const ctl = useRef<AbortController | null>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);

  const load = useCallback(async () => {
    try {
      const o = await salesApi.overview();
      setProspects(sortProspects(o.prospects));
      setSender(o.sender);
      setReady(o.ready);
      setLoadState("ok");
    } catch (e) {
      setLoadState(e instanceof Error ? e.message : "Prospects didn’t load.");
    }
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(t);
  }, [load]);

  /* ------------------------------------------------------------ derived */

  const byId = useMemo(() => new Map(prospects.map((p) => [p.id, p])), [prospects]);
  const active = activeId ? (byId.get(activeId) ?? null) : null;
  const categories = useMemo(() => [...new Set(prospects.map((p) => p.category))].sort(), [prospects]);
  const catFilter = categories.includes(cat as Prospect["category"]) ? cat : "all";

  const visible = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return prospects.filter(
      (p) =>
        (catFilter === "all" || p.category === catFilter) &&
        (st === "all" || p.status === st) &&
        (!needle || [p.name, p.email, p.address, p.category].join(" ").toLowerCase().includes(needle)),
    );
  }, [prospects, q, catFilter, st]);

  const count = (s: Stage) => prospects.filter((p) => p.status === s).length;
  const selected = [...sel].map((id) => byId.get(id)).filter((p): p is Prospect => !!p);
  const writable = selected.filter((p) => p.status !== "no");
  const exportable = selected.filter((p) => p.body && validEmail(p.email) && p.status !== "no");
  const waiting = count("drafted");
  const allShown = visible.length > 0 && visible.every((p) => sel.has(p.id));
  const known = useMemo(() => ({ emails: new Set(prospects.map((p) => p.email).filter(Boolean)), names: new Set(prospects.map((p) => nameKey(p.name))) }), [prospects]);

  const value = (p: Prospect, f: Field) => edits[p.id]?.[f] ?? p[f];

  /* ------------------------------------------------------------ updates */

  const merge = useCallback((list: Prospect[]) => {
    if (!list.length) return;
    const fresh = new Map(list.map((p) => [p.id, p]));
    setProspects((cur) => sortProspects([...cur.filter((p) => !fresh.has(p.id)), ...fresh.values()]));
  }, []);

  const dropEdits = (id: string, fields?: Field[]) =>
    setEdits((cur) => {
      if (!cur[id]) return cur;
      const next = { ...cur };
      if (!fields) delete next[id];
      else {
        const e = { ...next[id] };
        fields.forEach((f) => delete e[f]);
        next[id] = e;
      }
      return next;
    });

  function open(p: Prospect) {
    setActiveId(p.id);
    setSheet(true);
    setSaveNote("");
  }

  /** Edits save when the field loses focus. */
  async function saveField(p: Prospect, f: Field) {
    const v = edits[p.id]?.[f];
    if (v === undefined || v === p[f]) return;
    try {
      const { prospect } = await salesApi.patch(p.id, { [f]: v });
      merge([prospect]);
      dropEdits(p.id, [f]);
      setSaveNote("Saved.");
    } catch (e) {
      toast.error("Couldn’t save", { description: e instanceof Error ? e.message : undefined });
    }
  }

  async function moveTo(p: Prospect, stage: Stage) {
    try {
      const { prospect } = await salesApi.patch(p.id, { status: stage });
      merge([prospect]);
      toast.success(stage === "no" ? "Moved to Do not contact" : `Moved to ${STAGE_LABEL[stage]}`, {
        description: stage === "no" ? "This address is blocked, so it can’t be emailed by mistake." : p.status === "no" ? "The Do not contact block on this address is lifted." : undefined,
      });
    } catch (e) {
      toast.error("Couldn’t move it", { description: e instanceof Error ? e.message : undefined });
    }
  }

  /** The next prospect waiting for approval, in list order after this one. */
  function goNext(afterId: string | null, list = visible) {
    const order = list.map((p) => p.id);
    const at = afterId ? order.indexOf(afterId) : -1;
    const waitingList = list.filter((p) => p.status === "drafted" && p.id !== afterId);
    const next = waitingList.find((p) => order.indexOf(p.id) > at) ?? waitingList[0];
    if (next) {
      open(next);
      window.setTimeout(() => bodyRef.current?.focus({ preventScroll: true }), 0);
    } else {
      toast.show({ tone: "info", title: "No more pitches waiting for approval." });
    }
  }

  async function writePitches(list: Prospect[]) {
    if (!list.length || ctl.current) return;
    if (!sender.name) {
      toast.show({ tone: "info", title: "Add your sender details first", description: "So the pitches are signed." });
      setDlg("sender");
      return;
    }
    const abort = new AbortController();
    ctl.current = abort;
    let done = 0;
    const failed: string[] = [];
    try {
      for (let i = 0; i < list.length; i += PITCH_BATCH) {
        const batch = list.slice(i, i + PITCH_BATCH);
        setBusy(`Writing pitches ${i + 1}–${i + batch.length} of ${list.length}…`);
        const res = await salesApi.pitches(batch.map((p) => p.id), abort.signal);
        merge(res.written);
        res.written.forEach((p) => dropEdits(p.id, ["subject", "body"]));
        done += res.written.length;
        failed.push(...res.errors.map((e) => e.error));
      }
      if (done) toast.success(`${done} pitch${done === 1 ? "" : "es"} written`, { description: `Click Review pitches to read and approve them.${failed.length ? ` ${failed.length} didn’t come back: ${failed[0]}` : ""}` });
      else toast.error("No pitches came back", { description: failed[0] ?? "Try again." });
    } catch (e) {
      const stopped = e instanceof DOMException && e.name === "AbortError";
      toast.show({
        tone: stopped ? "info" : "error",
        title: stopped ? "Stopped" : "Pitch writing stopped",
        description: `${done ? `${done} written before it stopped. ` : ""}${stopped ? "A batch already started may still finish; refresh to see it." : e instanceof Error ? e.message : ""}`,
      });
      if (stopped) window.setTimeout(() => void load(), 4000);
    } finally {
      ctl.current = null;
      setBusy("");
    }
  }

  async function approveSend(p: Prospect) {
    if (sending) return;
    const subject = value(p, "subject").trim();
    const body = value(p, "body").trim();
    if (!subject || !body) return toast.error("Add a subject and an email first.");
    if (!validEmail(p.email)) return toast.error("This business has no valid email address.");
    if (!validEmail(sender.fromEmail)) {
      toast.show({ tone: "info", title: "Add your sending address in Sender details first." });
      setDlg("sender");
      return;
    }
    setSending(true);
    try {
      const { prospect } = await salesApi.send(p.id, subject, body);
      const nextList = visible.map((x) => (x.id === prospect.id ? prospect : x));
      merge([prospect]);
      dropEdits(p.id);
      toast.success(`Sent to ${p.name || p.email}`);
      goNext(p.id, nextList);
    } catch (e) {
      toast.error("Not sent", { description: e instanceof Error ? e.message : undefined, duration: 9000 });
    } finally {
      setSending(false);
    }
  }

  function exportCsv() {
    if (!exportable.length) return;
    const blob = new Blob([mailMergeCsv(exportable)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement("a"), { href: url, download: "tapik-mail-merge.csv" });
    document.body.append(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setPendingSent(exportable.map((p) => p.id));
  }

  async function markPendingSent() {
    const ids = pendingSent;
    setPendingSent([]);
    try {
      const { prospects: list } = await salesApi.markSent(ids);
      merge(list);
      toast.success(`${list.length} marked as sent`);
    } catch (e) {
      toast.error("Couldn’t mark them", { description: e instanceof Error ? e.message : undefined });
    }
  }

  async function copyEmail(p: Prospect) {
    try {
      await navigator.clipboard.writeText(`Subject: ${value(p, "subject")}\n\n${value(p, "body")}`);
      toast.success("Email copied");
    } catch {
      toast.error("Copy isn’t allowed here", { description: "Select the text and copy it." });
    }
  }

  function startReview() {
    setSt("drafted");
    const first = prospects.find((p) => p.status === "drafted" && (catFilter === "all" || p.category === catFilter));
    if (first) open(first);
  }

  /* ------------------------------------------------------------- render */

  if (loadState !== "ok" && loadState !== "loading") {
    return (
      <Frame>
        <div className="rounded-2xl border border-studio-line bg-studio-surface p-6">
          <p className="font-semibold">Sales didn’t load</p>
          <p className="mt-1 text-sm text-studio-ink-2">{loadState}</p>
          <Button className="mt-4" onClick={() => void load()}>
            Try again
          </Button>
        </div>
      </Frame>
    );
  }

  const tally = [
    { n: prospects.length, label: "prospects" },
    { n: waiting, label: "waiting for you" },
    { n: count("sent"), label: "sent" },
    { n: count("replied") + count("meeting"), label: "replied or meeting" },
  ];

  return (
    <Frame>
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <PageHeader
          title="Sales"
          description="Claude writes the subject and the email for each Zamboanga City prospect. You read it, edit if you like, and approve. Approving sends it from your Tapik address."
        />
        <dl className="flex flex-wrap gap-6" aria-live="polite">
          {tally.map((t) => (
            <div key={t.label} className="min-w-16">
              <dt className="sr-only">{t.label}</dt>
              <dd className="text-2xl leading-none font-semibold">{t.n}</dd>
              <dd aria-hidden className="mt-1 text-xs text-studio-ink-3">
                {t.label}
              </dd>
            </div>
          ))}
        </dl>
      </div>

      {(!ready.ai || !ready.email) && loadState === "ok" && (
        <p role="note" className="rounded-xl bg-studio-warn-soft px-4 py-3 text-sm text-studio-warn-ink">
          {!ready.ai && "Claude isn’t set up on the server yet (ANTHROPIC_API_KEY), so pitches can’t be written. "}
          {!ready.email && "Email sending isn’t set up yet (RESEND_API_KEY); until then use Open in Gmail or Export mail merge."}
        </p>
      )}

      {/* Toolbar: filters first, then actions. */}
      <div className="flex flex-wrap items-center gap-2">
        <Input type="search" aria-label="Search prospects" placeholder="Search name, email or address" value={q} onChange={(e) => setQ(e.target.value)} className="min-w-[180px] flex-1 basis-56" />
        <Select aria-label="Filter by category" value={catFilter} onChange={(e) => setCat(e.target.value)} className="w-auto">
          <option value="all">All categories</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </Select>
        <Select aria-label="Filter by stage" value={st} onChange={(e) => setSt(e.target.value as Stage | "all")} className="w-auto">
          <option value="all">All stages</option>
          {STAGES.map((s) => (
            <option key={s} value={s}>
              {STAGE_LABEL[s]}
            </option>
          ))}
        </Select>
        <Button icon={<UserPlus aria-hidden className="size-4" />} onClick={() => setDlg("add")}>
          Add prospects
        </Button>
        <Button icon={<Sparkles aria-hidden className="size-4" />} disabled={!ready.ai || !writable.length || !!busy} onClick={() => void writePitches(writable)}>
          {writable.length ? `Write pitches (${writable.length})` : "Write pitches"}
        </Button>
        <Button variant="primary" disabled={!waiting} onClick={startReview}>
          {waiting ? `Review pitches (${waiting})` : "Review pitches"}
        </Button>
        <Button icon={<Download aria-hidden className="size-4" />} disabled={!exportable.length} onClick={exportCsv}>
          {exportable.length ? `Export mail merge (${exportable.length})` : "Export mail merge"}
        </Button>
        <Button variant="ghost" icon={<Settings2 aria-hidden className="size-4" />} onClick={() => setDlg("sender")}>
          Sender details
        </Button>
      </div>

      {busy && (
        <div role="status" className="flex items-center gap-3 rounded-xl border border-studio-line bg-studio-sunken px-4 py-2.5">
          <span aria-hidden className="size-4 shrink-0 animate-spin rounded-full border-2 border-studio-line border-t-studio-action motion-reduce:animate-none" />
          <p className="flex-1 text-sm">{busy}</p>
          <Button size="sm" onClick={() => ctl.current?.abort()}>
            Stop
          </Button>
        </div>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
        {/* List */}
        <section aria-label="Prospects" className="overflow-hidden rounded-2xl border border-studio-line bg-studio-surface">
          <div className="flex items-center gap-2.5 border-b border-studio-line px-4 py-2.5 text-sm text-studio-ink-3">
            <label className="flex min-h-8 cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                className="size-4 accent-[var(--studio-action)]"
                checked={allShown}
                disabled={!visible.length}
                onChange={(e) =>
                  setSel((cur) => {
                    const next = new Set(cur);
                    visible.forEach((p) => (e.target.checked ? next.add(p.id) : next.delete(p.id)));
                    return next;
                  })
                }
              />
              {sel.size ? `${selected.length} selected` : "Select shown"}
            </label>
          </div>
          <div className="min-h-60 overflow-auto lg:max-h-[calc(100dvh-320px)]">
            {loadState === "loading" ? (
              <p className="px-5 py-9 text-sm text-studio-ink-3">Loading prospects…</p>
            ) : !prospects.length ? (
              <div className="px-5 py-9 text-sm text-studio-ink-3">
                <p className="mb-1 font-semibold text-studio-ink">No prospects yet.</p>
                Use Add prospects to have Claude search the web, paste business listings, or import a file.
              </div>
            ) : !visible.length ? (
              <p className="px-5 py-9 text-sm text-studio-ink-3">Nothing matches this search or filter.</p>
            ) : (
              <ul>
                {visible.map((p) => (
                  <li key={p.id} className={cn("grid grid-cols-[22px_minmax(0,1fr)_auto] items-center gap-2.5 border-b border-studio-line px-4 py-2.5 last:border-b-0 hover:bg-studio-raised", p.id === activeId && "bg-studio-raised shadow-[inset_3px_0_0_var(--studio-action)]")}>
                    <input
                      type="checkbox"
                      className="size-4 accent-[var(--studio-action)]"
                      aria-label={`Select ${p.name || "prospect"}`}
                      checked={sel.has(p.id)}
                      onChange={(e) =>
                        setSel((cur) => {
                          const next = new Set(cur);
                          if (e.target.checked) next.add(p.id);
                          else next.delete(p.id);
                          return next;
                        })
                      }
                    />
                    <button type="button" onClick={() => open(p)} aria-current={p.id === activeId ? "true" : undefined} className="min-w-0 cursor-pointer py-0.5 text-left focus-visible:outline-offset-4">
                      <span className="block truncate font-semibold">{p.name || "Unnamed business"}</span>
                      <span className="block truncate text-xs text-studio-ink-3">{[p.category, p.email].filter(Boolean).join(" · ")}</span>
                    </button>
                    <StageChip stage={p.status} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        {/* Detail: a full-screen sheet below lg. */}
        <section
          aria-label="Prospect details"
          className={cn(
            "lg:sticky lg:top-6",
            "max-lg:fixed max-lg:inset-0 max-lg:z-40 max-lg:overflow-auto max-lg:bg-studio-bg max-lg:px-4 max-lg:pt-[calc(env(safe-area-inset-top)+14px)] max-lg:pb-[calc(env(safe-area-inset-bottom)+24px)]",
            !(sheet && active) && "max-lg:hidden",
          )}
        >
          {!active ? (
            <p className="rounded-2xl border border-dashed border-studio-line px-6 py-10 text-sm text-studio-ink-3 max-lg:hidden">Pick a prospect to see their details and write or edit their pitch.</p>
          ) : (
            <Detail
              key={active.id}
              p={active}
              value={(f) => value(active, f)}
              onEdit={(f, v) => setEdits((cur) => ({ ...cur, [active.id]: { ...cur[active.id], [f]: v } }))}
              onBlur={(f) => void saveField(active, f)}
              bodyRef={bodyRef}
              sender={sender}
              ready={ready}
              sending={sending}
              writing={!!busy}
              saveNote={saveNote}
              onBack={() => setSheet(false)}
              onApprove={() => void approveSend(active)}
              onWrite={() => void writePitches([active])}
              onSkip={() => goNext(active.id)}
              onCopy={() => void copyEmail(active)}
              onMarkSent={() => void moveTo(active, "sent")}
              onStage={(s) => void moveTo(active, s)}
            />
          )}
        </section>
      </div>

      <AddProspectsDialog
        open={dlg === "add"}
        onOpenChange={(v) => setDlg(v ? "add" : null)}
        known={known}
        aiReady={ready.ai}
        onAdded={(created, note) => {
          merge(created);
          toast.success(note);
        }}
      />
      <SenderDialog open={dlg === "sender"} onOpenChange={(v) => setDlg(v ? "sender" : null)} sender={sender} emailReady={ready.email} onSaved={(s) => {
        setSender(s);
        toast.success("Sender details saved");
      }} />
      <MarkSentDialog count={pendingSent.length} onLater={() => setPendingSent([])} onMark={() => void markPendingSent()} />
    </Frame>
  );
}

function Frame({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto flex max-w-[1240px] flex-col gap-5 px-4 py-6 sm:px-6 lg:px-10 lg:py-10">{children}</div>;
}

/* ------------------------------------------------------------- detail */

function Detail({
  p,
  value,
  onEdit,
  onBlur,
  bodyRef,
  sender,
  ready,
  sending,
  writing,
  saveNote,
  onBack,
  onApprove,
  onWrite,
  onSkip,
  onCopy,
  onMarkSent,
  onStage,
}: {
  p: Prospect;
  value: (f: Field) => string;
  onEdit: (f: Field, v: string) => void;
  onBlur: (f: Field) => void;
  bodyRef: React.RefObject<HTMLTextAreaElement | null>;
  sender: SenderDetails;
  ready: SalesOverview["ready"];
  sending: boolean;
  writing: boolean;
  saveNote: string;
  onBack: () => void;
  onApprove: () => void;
  onWrite: () => void;
  onSkip: () => void;
  onCopy: () => void;
  onMarkSent: () => void;
  onStage: (s: Stage) => void;
}) {
  const body = value("body");
  const draft = { ...p, subject: value("subject"), body };
  const hasBody = !!body.trim();
  const canSend = hasBody && validEmail(p.email) && p.status !== "no";
  const approvable = canApprove(draft) && ready.email;

  const message =
    p.status === "no"
      ? "This business asked not to be contacted. Nothing will be sent."
      : !validEmail(p.email)
        ? "No email address for this business. Reach them by phone or Messenger instead."
        : !hasBody
          ? "No pitch yet. Write one, read it, then approve it to send."
          : p.status === "drafted" || p.status === "new"
            ? `Read the subject and email above. Approve and send emails it to ${p.email} from ${sender.fromEmail || "your sending address (add it in Sender details)"}.${ready.email ? "" : " Email sending isn’t set up on the server yet."}`
            : p.status === "sent"
              ? `${p.sentAt ? `Sent ${new Date(p.sentAt).toLocaleString("en-PH")}` : "Marked as sent"}. Move it to Replied or Meeting set when they answer.`
              : "Already contacted. Move it along with the stage buttons below.";

  return (
    <div className="flex flex-col gap-4">
      <Button size="sm" className="self-start lg:hidden" icon={<ArrowLeft aria-hidden className="size-4" />} onClick={onBack}>
        Back to list
      </Button>
      <ProspectCard p={p} />

      <div className="flex flex-col gap-3 rounded-2xl border border-studio-line bg-studio-surface p-4">
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="text-studio-ink-3">Subject</span>
          <Input maxLength={140} value={value("subject")} onChange={(e) => onEdit("subject", e.target.value)} onBlur={() => onBlur("subject")} />
        </label>
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="text-studio-ink-3">Email</span>
          <Textarea
            ref={bodyRef}
            rows={12}
            className="min-h-64 leading-relaxed"
            placeholder="No pitch yet. Write one with Claude, or type your own."
            value={body}
            onChange={(e) => onEdit("body", e.target.value)}
            onBlur={() => onBlur("body")}
          />
        </label>
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="text-studio-ink-3">Your notes</span>
          <Input placeholder="Who you spoke to, what they asked, next step" value={value("notes")} onChange={(e) => onEdit("notes", e.target.value)} onBlur={() => onBlur("notes")} />
        </label>

        <div className={cn("flex flex-col gap-3 rounded-xl border border-studio-line bg-studio-sunken p-3.5", p.status === "drafted" && "border-studio-action shadow-[inset_4px_0_0_var(--studio-action)]")}>
          <p className="text-sm">{message}</p>
          <div className="flex flex-wrap gap-2">
            {hasBody && (
              <Button variant="primary" icon={<Mail aria-hidden className="size-4" />} loading={sending} disabled={!approvable || writing} onClick={onApprove}>
                {sending ? "Sending…" : "Approve and send"}
              </Button>
            )}
            <Button variant={hasBody ? "secondary" : "primary"} icon={<Sparkles aria-hidden className="size-4" />} disabled={!ready.ai || writing || sending || p.status === "no"} onClick={onWrite}>
              {hasBody ? "Rewrite pitch" : "Write pitch"}
            </Button>
            <Button variant="ghost" onClick={onSkip}>
              Skip for now
            </Button>
          </div>
        </div>

        <details className="group">
          <summary className="inline-flex min-h-8 cursor-pointer items-center text-sm text-studio-ink-3 hover:text-studio-ink">Other ways to send</summary>
          <div className="mt-2 flex flex-wrap gap-2">
            <a
              href={canSend ? gmailUrl(draft) : undefined}
              target="_blank"
              rel="noopener noreferrer"
              aria-disabled={!canSend}
              className={cn("inline-flex h-9 items-center gap-2 rounded-lg border border-studio-line bg-studio-surface px-3 text-sm font-medium hover:bg-studio-raised", !canSend && "pointer-events-none opacity-45")}
            >
              <ExternalLink aria-hidden className="size-4" />
              Open in Gmail
            </a>
            <Button size="sm" icon={<Copy aria-hidden className="size-4" />} disabled={!hasBody} onClick={onCopy}>
              Copy email
            </Button>
            <Button size="sm" disabled={!canSend || CONTACTED.includes(p.status)} onClick={onMarkSent}>
              Mark as sent
            </Button>
          </div>
        </details>

        <p className="text-xs text-studio-ink-3" role="status">
          {saveNote || "Edits save when you click away from a field. Approving sends exactly what’s in the boxes above."}
        </p>

        <div role="group" aria-label="Move to stage" className="flex flex-wrap items-center gap-1.5 border-t border-studio-line pt-3">
          <span className="mr-1 text-xs text-studio-ink-3">Stage</span>
          {STAGES.map((s) => (
            <Button key={s} size="sm" variant={p.status === s ? "primary" : "secondary"} aria-pressed={p.status === s} onClick={() => p.status !== s && onStage(s)}>
              {STAGE_LABEL[s]}
            </Button>
          ))}
        </div>
      </div>
    </div>
  );
}
