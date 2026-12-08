"use client";

import { useEffect, useId, useRef, useState } from "react";
import { INQUIRY_LOCAL_KEY, type Inquiry } from "@/lib/inquiries";

/**
 * "Message us": the public site's one way in. Posts to /api/inquiries.
 * `note` fills in "What do you need?" (a template page names its template); the visitor can change it.
 */
export function MessageDialog({ open, note = "", onClose }: { open: boolean; note?: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  useEffect(() => {
    if (open) return;
    setSent(false);
    setError("");
  }, [open]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setError("");
    setPending(true);
    const data = new FormData(event.currentTarget);
    const payload = {
      name: String(data.get("name") ?? ""),
      contact: String(data.get("contact") ?? ""),
      note: String(data.get("note") ?? ""),
      website: String(data.get("website") ?? ""),
    };
    try {
      const res = await fetch("/api/inquiries", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = (await res.json()) as { ok?: boolean; error?: string; stored?: string };
      if (!res.ok || !body.ok) {
        setError(body.error || "The message didn't send. Try again.");
        return;
      }
      if (body.stored === "local") {
        const item: Inquiry = {
          id: crypto.randomUUID(),
          name: payload.name.trim(),
          contact: payload.contact.trim(),
          note: payload.note.trim(),
          seen: false,
          createdAt: new Date().toISOString(),
        };
        const prev = JSON.parse(window.localStorage.getItem(INQUIRY_LOCAL_KEY) || "[]") as Inquiry[];
        window.localStorage.setItem(INQUIRY_LOCAL_KEY, JSON.stringify([item, ...(Array.isArray(prev) ? prev : [])]));
      }
      setSent(true);
    } catch {
      setError("The message didn't send. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <dialog ref={ref} className="message" aria-labelledby={titleId} onClose={onClose}>
      {sent ? (
        <div className="message-body">
          <h2 id={titleId}>Message sent</h2>
          <p>We have your name and how to reach you. Someone in the studio will follow up.</p>
          <div className="row">
            <button type="button" className="primary" onClick={onClose}>
              Close
            </button>
          </div>
        </div>
      ) : (
        // Keyed on the note so a different "Get this card" starts with its own template's name.
        <form key={note} onSubmit={(event) => void submit(event)}>
          <h2 id={titleId}>Message us</h2>
          <p>Tell us you want a card. The studio keeps your name so we know who to reply to.</p>
          <label>
            Name
            <input name="name" autoComplete="name" required minLength={2} maxLength={80} />
          </label>
          <label>
            Email or mobile
            <input name="contact" autoComplete="email" required maxLength={120} />
          </label>
          <label>
            What do you need?
            <textarea name="note" maxLength={500} rows={3} defaultValue={note} />
          </label>
          <label className="hp">
            Website
            <input name="website" tabIndex={-1} autoComplete="off" />
          </label>
          {error ? <p className="error">{error}</p> : null}
          <div className="row">
            <button type="button" className="text-link" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="primary" disabled={pending}>
              {pending ? "Sending" : "Send message"}
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
}
