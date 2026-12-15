"use client";

import { Popover } from "radix-ui";
import { Bell, Mail } from "lucide-react";
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { INQUIRY_LOCAL_KEY, type Inquiry } from "@/lib/inquiries";
import { useDB } from "@/lib/services/data";
import { pendingRequestCount } from "@/lib/services/requests";
import { isFirebaseMode } from "@/lib/services/session";
import { formatRelative } from "@/lib/utils";

const NOTIFIED = "tapik:notified-inquiries";

type Permission = NotificationPermission | "unsupported";

type Alerts = {
  messages: Inquiry[];
  unseen: number;
  pending: number;
  total: number;
  permission: Permission;
  enable: () => Promise<void>;
};

const AlertContext = createContext<Alerts | null>(null);

function readNotified(): Set<string> {
  try {
    const raw = JSON.parse(sessionStorage.getItem(NOTIFIED) || "[]");
    return new Set(Array.isArray(raw) ? raw.filter((id) => typeof id === "string") : []);
  } catch {
    return new Set();
  }
}

function writeNotified(ids: Set<string>) {
  sessionStorage.setItem(NOTIFIED, JSON.stringify([...ids]));
}

async function loadMessages(): Promise<Inquiry[]> {
  if (!isFirebaseMode) {
    try {
      const raw = JSON.parse(localStorage.getItem(INQUIRY_LOCAL_KEY) || "[]");
      return Array.isArray(raw) ? raw : [];
    } catch {
      return [];
    }
  }
  const res = await fetch("/api/inquiries");
  if (!res.ok) return [];
  const body = (await res.json()) as { inquiries?: Inquiry[] };
  return body.inquiries ?? [];
}

function registerWorker() {
  if (!("serviceWorker" in navigator)) return;
  void navigator.serviceWorker.register("/studio-sw.js").catch(() => {});
}

async function showBrowserNotice(item: Inquiry) {
  const title = item.cardId ? `New message on ${item.cardName || "a card"}’s card` : "New message";
  const options: NotificationOptions = {
    body: item.note.trim() ? `${item.name}: ${item.note.trim()}` : `${item.name} · ${item.contact}`,
    tag: `inquiry-${item.id}`,
    data: { url: "/admin/inquiries" },
  };
  try {
    const ready = navigator.serviceWorker?.ready;
    const reg = ready ? await Promise.race([ready, new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 1500))]) : null;
    if (reg) {
      await reg.showNotification(title, options);
      return;
    }
  } catch {
    /* The page notification below still works while this tab is open. */
  }
  const notice = new Notification(title, options);
  notice.onclick = () => {
    window.focus();
    window.location.assign("/admin/inquiries");
  };
}

export function StudioAlerts({ children }: { children: ReactNode }) {
  const { db, hydrated } = useDB();
  const [messages, setMessages] = useState<Inquiry[]>([]);
  const [permission, setPermission] = useState<Permission>("default");
  const booted = useRef(false);
  const announced = useRef<Set<string>>(new Set());

  const pending = hydrated ? pendingRequestCount(db) : 0;
  const unseen = useMemo(() => messages.filter((item) => !item.seen).length, [messages]);

  useEffect(() => {
    setPermission(typeof Notification === "undefined" ? "unsupported" : Notification.permission);
    if (typeof Notification !== "undefined" && Notification.permission === "granted") registerWorker();
    announced.current = readNotified();
  }, []);

  useEffect(() => {
    let stop = false;
    async function tick() {
      const list = await loadMessages();
      if (stop) return;
      setMessages(list);
      const fresh = list.filter((item) => !item.seen);
      if (!booted.current) {
        booted.current = true;
        for (const item of fresh) announced.current.add(item.id);
        writeNotified(announced.current);
        return;
      }
      const canNotify = typeof Notification !== "undefined" && Notification.permission === "granted";
      for (const item of fresh) {
        if (announced.current.has(item.id)) continue;
        announced.current.add(item.id);
        if (canNotify) void showBrowserNotice(item);
      }
      writeNotified(announced.current);
    }
    void tick();
    const timer = window.setInterval(() => void tick(), 20000);
    const onWake = () => void tick();
    window.addEventListener("focus", onWake);
    window.addEventListener("tapik-alerts", onWake);
    window.addEventListener("storage", onWake);
    return () => {
      stop = true;
      window.clearInterval(timer);
      window.removeEventListener("focus", onWake);
      window.removeEventListener("tapik-alerts", onWake);
      window.removeEventListener("storage", onWake);
    };
  }, []);

  async function enable() {
    if (typeof Notification === "undefined") {
      setPermission("unsupported");
      return;
    }
    const result = await Notification.requestPermission();
    setPermission(result);
    if (result !== "granted") return;
    registerWorker();
    const newest = messages.find((item) => !item.seen);
    if (newest) {
      void showBrowserNotice(newest);
      return;
    }
    const notice = new Notification("Notifications are on", { body: "New messages will show up here.", tag: "tapik-notifications-on" });
    notice.onclick = () => window.focus();
  }

  const value: Alerts = { messages, unseen, pending, total: unseen + pending, permission, enable };
  return <AlertContext.Provider value={value}>{children}</AlertContext.Provider>;
}

export function useStudioAlerts(): Alerts {
  const value = useContext(AlertContext);
  if (!value) return { messages: [], unseen: 0, pending: 0, total: 0, permission: "default", enable: async () => {} };
  return value;
}

/** Bell for the studio sidebar. Messages are listed first. */
export function StudioBell() {
  const { messages, unseen, pending, total, permission, enable } = useStudioAlerts();
  const fresh = messages.filter((item) => !item.seen).slice(0, 6);

  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <button
          type="button"
          aria-label={total ? `Notifications, ${total} new` : "Notifications"}
          className="relative inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-lg text-studio-ink-2 hover:bg-studio-raised hover:text-studio-ink"
        >
          <Bell aria-hidden className="size-5" strokeWidth={1.75} />
          {total > 0 && (
            <span aria-hidden className="absolute top-1.5 right-1.5 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full border-2 border-studio-surface bg-studio-danger px-1 text-[10px] leading-none font-bold text-studio-on-danger tabular-nums">
              {total > 9 ? "9+" : total}
            </span>
          )}
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={8}
          collisionPadding={12}
          className="z-[70] flex max-h-[min(520px,75dvh)] w-[min(340px,calc(100vw-24px))] flex-col overflow-hidden rounded-2xl border border-studio-line bg-studio-surface text-studio-ink shadow-[0_16px_40px_rgb(0_0_0/0.18)]"
        >
          <div className="flex items-center justify-between gap-3 border-b border-studio-line px-4 py-3">
            <h2 className="text-base font-semibold">Notifications</h2>
            {total > 0 && <span className="text-2xs text-studio-ink-3">{total} new</span>}
          </div>
          {permission === "default" && (
            <div className="border-b border-studio-line px-4 py-3">
              <button type="button" onClick={() => void enable()} className="cursor-pointer text-sm font-semibold text-studio-action-ink">
                Turn on browser notifications
              </button>
            </div>
          )}
          {permission === "denied" && <p className="border-b border-studio-line px-4 py-3 text-sm text-studio-ink-3">Browser notifications are blocked for this site.</p>}
          {fresh.length === 0 && pending === 0 ? (
            <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
              <Bell aria-hidden className="size-6 text-studio-ink-3" strokeWidth={1.5} />
              <p className="text-sm font-semibold">Nothing new</p>
              <p className="text-sm text-studio-ink-3">New messages and template requests show up here.</p>
            </div>
          ) : (
            <ul className="studio-scroll flex flex-col overflow-y-auto">
              {fresh.map((item) => (
                <li key={item.id} className="border-b border-studio-line last:border-b-0">
                  <a href="/admin/inquiries" className="flex gap-3 px-4 py-3.5 hover:bg-studio-raised">
                    <span aria-hidden className="mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-studio-danger-soft text-studio-danger-ink">
                      <Mail className="size-4" strokeWidth={2} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-baseline gap-x-2 text-sm font-semibold">
                        {item.name}
                        <span className="text-2xs font-semibold text-studio-danger-ink">Priority</span>
                      </span>
                      <span className="mt-0.5 block truncate text-sm text-studio-ink-2">{item.note.trim() || item.contact}</span>
                      <span className="mt-1 block text-2xs text-studio-ink-3">{formatRelative(item.createdAt)}</span>
                    </span>
                  </a>
                </li>
              ))}
              {unseen > fresh.length && (
                <li className="border-b border-studio-line px-4 py-2 text-2xs text-studio-ink-3">{unseen - fresh.length} more messages</li>
              )}
              {pending > 0 && (
                <li>
                  <a href="/admin/template-requests" className="flex items-center justify-between gap-3 px-4 py-3.5 text-sm hover:bg-studio-raised">
                    <span className="font-semibold">Template requests</span>
                    <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-studio-action px-1.5 text-2xs font-semibold text-studio-on-action tabular-nums">{pending}</span>
                  </a>
                </li>
              )}
            </ul>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
