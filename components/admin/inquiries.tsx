"use client";

import { useCallback, useEffect, useState } from "react";
import { INQUIRY_LOCAL_KEY, type Inquiry } from "@/lib/inquiries";
import { isFirebaseMode } from "@/lib/services/mode";

const LOCAL_KEY = INQUIRY_LOCAL_KEY;

function readLocal(): Inquiry[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_KEY);
    const parsed = raw ? (JSON.parse(raw) as Inquiry[]) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocal(items: Inquiry[]) {
  window.localStorage.setItem(LOCAL_KEY, JSON.stringify(items));
}

export function Inquiries() {
  const [items, setItems] = useState<Inquiry[] | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!isFirebaseMode) {
      setItems(readLocal());
      return;
    }
    const res = await fetch("/api/inquiries");
    if (!res.ok) {
      setError("Messages didn't load. Sign in and try again.");
      setItems([]);
      return;
    }
    const data = (await res.json()) as { inquiries: Inquiry[] };
    setItems(data.inquiries);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function markSeen(item: Inquiry) {
    if (item.seen) return;
    setItems((current) => current?.map((row) => (row.id === item.id ? { ...row, seen: true } : row)) ?? current);
    if (!isFirebaseMode) {
      writeLocal(readLocal().map((row) => (row.id === item.id ? { ...row, seen: true } : row)));
      window.dispatchEvent(new Event("tapik-alerts"));
      return;
    }
    await fetch("/api/inquiries", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id: item.id, seen: true }),
    });
    window.dispatchEvent(new Event("tapik-alerts"));
  }

  const fresh = items?.filter((item) => !item.seen).length ?? 0;

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8 sm:px-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-[-0.03em]">Messages</h1>
        <p className="text-sm text-studio-ink-2">People who asked for a card on the Tapik page, and messages from the contact form on clients’ cards.</p>
      </header>

      {error ? <p className="text-sm text-studio-danger-ink">{error}</p> : null}

      {items === null ? (
        <p className="text-sm text-studio-ink-3">Loading messages.</p>
      ) : items.length === 0 ? (
        <p className="text-sm text-studio-ink-2">No messages yet.</p>
      ) : (
        <>
          <p className="text-sm text-studio-ink-3">{fresh === 0 ? "All caught up." : `${fresh} new`}</p>
          <ul className="flex flex-col gap-3">
            {items.map((item) => (
              <li key={item.id} className="rounded-2xl bg-studio-surface p-4 shadow-[0_12px_28px_rgb(20_28_24/0.06)]">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold tracking-[-0.02em]">{item.name}</p>
                    <p className="text-sm text-studio-ink-2">{item.contact}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <time className="text-xs text-studio-ink-3" dateTime={item.createdAt}>
                      {item.createdAt ? new Date(item.createdAt).toLocaleString() : ""}
                    </time>
                    {item.seen ? (
                      <span className="text-xs text-studio-ink-3">Seen</span>
                    ) : (
                      <button type="button" className="min-h-11 rounded-full bg-studio-action-soft px-3 text-sm font-semibold text-studio-action-ink" onClick={() => void markSeen(item)}>
                        Mark seen
                      </button>
                    )}
                  </div>
                </div>
                <p className="mt-2 text-xs font-semibold text-studio-ink-3">
                  {item.cardId ? `Contact form on ${item.cardName || "a card"}’s card` : "Asked for a card"}
                  {item.topic ? ` · ${item.topic}` : ""}
                </p>
                {item.note ? <p className="mt-2 text-sm whitespace-pre-line text-studio-ink">{item.note}</p> : null}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
