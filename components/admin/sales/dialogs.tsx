"use client";

import { FileUp } from "lucide-react";
import { useRef, useState } from "react";
import { TONES, TONE_LABEL, validEmail, type Prospect, type SenderDetails, type Tone } from "@/lib/sales/shared";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { salesApi } from "./api";

type Found = Awaited<ReturnType<typeof salesApi.extract>>["businesses"][number] & { dup: boolean; pick: boolean };

/* ------------------------------------------------------- Add prospects */

export function AddProspectsDialog({
  open,
  onOpenChange,
  known,
  aiReady,
  onAdded,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  /** Emails already in the list, lowercase. */
  known: Set<string>;
  aiReady: boolean;
  onAdded: (created: Prospect[], note: string) => void;
}) {
  const [text, setText] = useState("");
  const [found, setFound] = useState<Found[] | null>(null);
  const [note, setNote] = useState("");
  const [working, setWorking] = useState<"find" | "save" | "import" | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const reset = () => {
    setText("");
    setFound(null);
    setNote("");
    setWorking(null);
  };
  const close = (v: boolean) => {
    if (!v) reset();
    onOpenChange(v);
  };

  async function find() {
    if (!text.trim()) return setNote("Paste some text first.");
    setWorking("find");
    setNote("Reading the text…");
    try {
      const { businesses } = await salesApi.extract(text.slice(0, 20_000));
      const list = businesses.map((b) => {
        const dup = !!b.email && known.has(b.email);
        return { ...b, dup, pick: validEmail(b.email) && !dup };
      });
      setFound(list);
      setNote(list.length ? "Businesses without an email can still be added; you’ll reach them by phone or Messenger." : "No businesses found in that text.");
    } catch (e) {
      setNote(e instanceof Error ? e.message : "Claude couldn’t read that.");
    } finally {
      setWorking(null);
    }
  }

  async function save() {
    const picks = (found ?? []).filter((f) => f.pick);
    if (!picks.length) return setNote("Select at least one business.");
    setWorking("save");
    try {
      const res = await salesApi.add(picks.map((b) => ({ name: b.name, category: b.category, email: b.email, phone: b.phone, address: b.address, source: b.source })));
      onAdded(res.created, `${res.created.length} prospect${res.created.length === 1 ? "" : "s"} added.${res.skippedDuplicate ? ` ${res.skippedDuplicate} already in your list.` : ""}`);
      close(false);
    } catch (e) {
      setNote(e instanceof Error ? e.message : "Those didn’t save.");
      setWorking(null);
    }
  }

  /** A JSON export of the old Sales agent page: an array of prospects, or { prospects, sender }. */
  async function importFile(file: File) {
    setWorking("import");
    setNote("Importing…");
    try {
      if (file.size > 2_000_000) throw new Error("That file is too big (2 MB at most).");
      const data = JSON.parse(await file.text()) as unknown;
      const prospects = Array.isArray(data) ? data : (data as { prospects?: unknown[] })?.prospects;
      const sender = Array.isArray(data) ? undefined : (data as { sender?: unknown })?.sender;
      if (!Array.isArray(prospects) || !prospects.length) throw new Error("No prospects in that file.");
      const res = await salesApi.add(prospects, sender);
      const skipped = [res.skippedDuplicate && `${res.skippedDuplicate} already in your list`, res.skippedInvalid && `${res.skippedInvalid} unreadable`].filter(Boolean).join(", ");
      onAdded(res.created, `${res.created.length} imported.${skipped ? ` Skipped: ${skipped}.` : ""}`);
      close(false);
    } catch (e) {
      setNote(e instanceof SyntaxError ? "That file isn’t valid JSON." : e instanceof Error ? e.message : "The import didn’t work.");
      setWorking(null);
    }
  }

  const picked = (found ?? []).filter((f) => f.pick).length;

  return (
    <Dialog
      open={open}
      onOpenChange={close}
      size="lg"
      title="Add prospects"
      description="Paste anything with business details in it: a Facebook page intro, a Google Maps listing, a directory page. Claude pulls out each business and its contact details."
      footer={
        <>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="sr-only"
            tabIndex={-1}
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void importFile(f);
            }}
          />
          <Button variant="ghost" className="mr-auto" icon={<FileUp aria-hidden className="size-4" />} loading={working === "import"} disabled={!!working} onClick={() => fileRef.current?.click()}>
            Import a file
          </Button>
          <Button onClick={() => close(false)}>Cancel</Button>
          {found?.length ? (
            <Button variant="primary" loading={working === "save"} disabled={!!working || !picked} onClick={() => void save()}>
              Add selected{picked ? ` (${picked})` : ""}
            </Button>
          ) : (
            <Button variant="primary" loading={working === "find"} disabled={!!working || !aiReady || !text.trim()} onClick={() => void find()}>
              Find businesses
            </Button>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label="Pasted text" hint={aiReady ? undefined : "Claude isn’t set up on the server yet (ANTHROPIC_API_KEY). You can still import a file."}>
          {({ id, describedBy }) => (
            <Textarea
              id={id}
              aria-describedby={describedBy}
              value={text}
              rows={7}
              maxLength={20_000}
              placeholder="e.g. Kusina Zambo · Restaurant · Pilar St., Zamboanga City · 0917 000 0000 · kusinazambo@gmail.com"
              onChange={(e) => {
                setText(e.target.value);
                if (found) setFound(null);
              }}
            />
          )}
        </Field>
        {found && found.length > 0 && (
          <fieldset className="flex flex-col gap-1.5">
            <legend className="mb-1.5 text-sm font-medium">Businesses found</legend>
            <div className="max-h-72 overflow-auto rounded-xl border border-studio-line">
              {found.map((f, i) => (
                <label key={`${f.name}-${i}`} className="grid cursor-pointer grid-cols-[22px_minmax(0,1fr)] gap-2.5 border-b border-studio-line px-3 py-2.5 text-sm last:border-b-0 hover:bg-studio-raised">
                  <input
                    type="checkbox"
                    className="mt-0.5 size-4 accent-[var(--studio-action)]"
                    checked={f.pick}
                    onChange={(e) => setFound((cur) => cur?.map((x, j) => (j === i ? { ...x, pick: e.target.checked } : x)) ?? cur)}
                  />
                  <span className="min-w-0">
                    <span className="block font-medium">{f.name}</span>
                    <span className="block text-xs text-studio-ink-3">{[f.category, f.email || "no email found", f.dup ? "already in your list" : ""].filter(Boolean).join(" · ")}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
        {note && (
          <p role="status" className="text-sm text-studio-ink-2">
            {note}
          </p>
        )}
        <p className="text-xs text-studio-ink-3">Import a file: a JSON export of prospects (from the old Sales agent page). Pitches and stages come along; anyone already in your list is skipped.</p>
      </div>
    </Dialog>
  );
}

/* ------------------------------------------------------ Sender details */

export function SenderDialog({
  open,
  onOpenChange,
  sender,
  emailReady,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  sender: SenderDetails;
  emailReady: boolean;
  onSaved: (s: SenderDetails) => void;
}) {
  const [form, setForm] = useState<SenderDetails>(sender);
  const [domains, setDomains] = useState("");
  const [checking, setChecking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [lastOpen, setLastOpen] = useState(open);

  // Opening the dialog starts from the saved details.
  if (open !== lastOpen) {
    setLastOpen(open);
    if (open) {
      setForm(sender);
      setDomains("");
      setError("");
    }
  }

  const set = <K extends keyof SenderDetails>(k: K, v: SenderDetails[K]) => setForm((f) => ({ ...f, [k]: v }));

  async function check() {
    setChecking(true);
    setDomains("Checking Resend…");
    try {
      const { domains: list } = await salesApi.domains();
      const verified = list.find((d) => /verified/i.test(d.status)) ?? list[0];
      setDomains(
        list.length
          ? `${list.map((d) => `${d.name}: ${d.status}`).join("\n")}\nUse an address on a domain marked verified, e.g. you@${verified?.name ?? "yourdomain.com"}`
          : "No domains in Resend yet. Add and verify one (for example tapik.online) in Resend, then come back.",
      );
    } catch (e) {
      setDomains(e instanceof Error ? e.message : "Couldn’t reach Resend.");
    } finally {
      setChecking(false);
    }
  }

  async function save() {
    const s = { ...form, fromEmail: form.fromEmail.trim().toLowerCase(), replyTo: form.replyTo.trim().toLowerCase() };
    if (s.fromEmail && !validEmail(s.fromEmail)) return setError("The sending address doesn’t look like an email.");
    if (s.replyTo && !validEmail(s.replyTo)) return setError("The reply address doesn’t look like an email.");
    setSaving(true);
    try {
      const res = await salesApi.saveSender(s);
      onSaved(res.sender);
      onOpenChange(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Those details didn’t save.");
    } finally {
      setSaving(false);
    }
  }

  const text = (k: keyof Omit<SenderDetails, "tone">, label: string, extra?: { placeholder?: string; type?: string; hint?: string }) => (
    <Field label={label} hint={extra?.hint}>
      {({ id, describedBy }) => <Input id={id} aria-describedby={describedBy} type={extra?.type ?? "text"} placeholder={extra?.placeholder} value={form[k]} onChange={(e) => set(k, e.target.value)} />}
    </Field>
  );

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      size="lg"
      title="Sender details"
      description="Every pitch is signed with these. Leave a field blank to keep it out of the email."
      footer={
        <>
          <Button onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button variant="primary" loading={saving} onClick={() => void save()}>
            Save details
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          {text("name", "Your name")}
          {text("role", "Title")}
          {text("mobile", "Mobile", { placeholder: "09xx xxx xxxx", type: "tel" })}
          {text("fb", "Facebook page", { placeholder: "facebook.com/…" })}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {text("fromEmail", "Send from", { type: "email", placeholder: "sales@tapik.online", hint: "An address on your Resend-verified domain." })}
          {text("replyTo", "Replies go to", { type: "email", placeholder: "your Gmail address" })}
        </div>
        <div className="flex flex-col gap-2">
          <div>
            <Button size="sm" loading={checking} disabled={!emailReady} onClick={() => void check()}>
              Check my Resend domains
            </Button>
            {!emailReady && <span className="ml-2 text-xs text-studio-ink-3">Needs RESEND_API_KEY on the server.</span>}
          </div>
          {domains && (
            <p role="status" className="rounded-lg bg-studio-sunken px-3 py-2 text-sm whitespace-pre-wrap [overflow-wrap:anywhere]">
              {domains}
            </p>
          )}
        </div>
        {text("offer", "Offer (optional)", { placeholder: "e.g. First 10 Zamboanga businesses get the default template set up free" })}
        <Field label="Language">
          {({ id }) => (
            <Select id={id} value={form.tone} onChange={(e) => set("tone", e.target.value as Tone)}>
              {TONES.map((t) => (
                <option key={t} value={t}>
                  {TONE_LABEL[t]}
                </option>
              ))}
            </Select>
          )}
        </Field>
        {error && (
          <p role="alert" className="text-sm text-studio-danger-ink">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  );
}


/* ------------------------------------------------- After a CSV export */

export function MarkSentDialog({ count, onLater, onMark }: { count: number; onLater: () => void; onMark: () => void }) {
  return (
    <Dialog
      open={count > 0}
      onOpenChange={(v) => !v && onLater()}
      title="CSV saved"
      description={`Once you’ve sent these ${count} email${count === 1 ? "" : "s"} from your mail merge, mark them as sent so they move out of the queue.`}
      footer={
        <>
          <Button onClick={onLater}>Not yet</Button>
          <Button variant="primary" onClick={onMark}>
            Mark as sent
          </Button>
        </>
      }
    >
      <p className="text-sm text-studio-ink-2">Import it into a Google Sheet, then send with a mail-merge add-on (YAMM or GMass) or Gmail’s built-in mail merge. Keep Email, Subject and Body as the merge fields.</p>
    </Dialog>
  );
}
