"use client";

import type { BusinessDetails, Prospect, SalesOverview, SearchHit, SenderDetails } from "@/lib/sales/shared";

/** JSON request to /api/sales; throws the server's own message on failure. */
async function call<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { cache: "no-store", ...init, headers: init?.body ? { "content-type": "application/json", ...init.headers } : init?.headers });
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") throw e;
    throw new Error("No connection. Check your internet and try again.");
  }
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error ?? "Something went wrong. Try again.");
  return data;
}

const json = (method: string, body: unknown, signal?: AbortSignal): RequestInit => ({ method, body: JSON.stringify(body), signal });

export const salesApi = {
  overview: () => call<SalesOverview>("/api/sales"),
  add: (prospects: unknown[], sender?: unknown) =>
    call<{ created: Prospect[]; skippedDuplicate: number; skippedInvalid: number }>("/api/sales/prospects", json("POST", { prospects, sender })),
  patch: (id: string, patch: Partial<Pick<Prospect, "subject" | "body" | "notes" | "status">>) =>
    call<{ prospect: Prospect }>(`/api/sales/prospects/${encodeURIComponent(id)}`, json("PATCH", patch)),
  markSent: (ids: string[]) => call<{ prospects: Prospect[] }>("/api/sales/prospects/mark-sent", json("POST", { ids })),
  saveSender: (sender: SenderDetails) => call<{ sender: SenderDetails }>("/api/sales/sender", json("PUT", sender)),
  extract: (text: string) => call<{ businesses: BusinessDetails[] }>("/api/sales/extract", json("POST", { text })),
  search: (query: string, count: number, signal: AbortSignal) =>
    call<{ businesses: SearchHit[]; searches: number; pages: number }>("/api/sales/search", json("POST", { query, count }, signal)),
  pitches: (ids: string[], signal: AbortSignal) =>
    call<{ written: Prospect[]; errors: { id: string; error: string }[] }>("/api/sales/pitches", json("POST", { ids }, signal)),
  send: (id: string, subject: string, body: string) => call<{ prospect: Prospect }>("/api/sales/send", json("POST", { id, subject, body })),
  domains: () => call<{ domains: { name: string; status: string }[] }>("/api/sales/domains"),
};
