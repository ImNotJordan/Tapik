/**
 * Sales outreach (Tapik Studio → Sales): the shared shapes and rules.
 * Plain TypeScript so the screen, the API routes and the import agree.
 *
 * Flow: prospects come in (a web search by Claude, pasted listings read by
 * Claude, or an import file; found businesses are only added once picked),
 * Claude drafts one pitch each, an admin reads and edits it, and only
 * "Approve and send" emails it (Resend, from the sender address in Sender details).
 * Nothing is ever sent without that click.
 */
import { z } from "zod";

export const STAGES = ["new", "drafted", "sent", "replied", "meeting", "no"] as const;
export type Stage = (typeof STAGES)[number];

export const STAGE_LABEL: Record<Stage, string> = {
  new: "New",
  drafted: "Waiting for approval",
  sent: "Sent",
  replied: "Replied",
  meeting: "Meeting set",
  no: "Do not contact",
};

export const CATEGORIES = ["Food & café", "Logistics & trucking", "Real estate", "Dental & clinic", "Hotel & inn", "Other"] as const;
export type Category = (typeof CATEGORIES)[number];

/** Live sample cards a pitch links to, so the prospect can tap through a real example. */
export const SAMPLE_CARDS: Partial<Record<Category, string>> = {
  "Food & café": "https://tapik.online/c/kapehan-sa-calle-real",
  "Logistics & trucking": "https://tapik.online/c/joel-mercado",
  "Real estate": "https://tapik.online/c/carmela-reyes-tan",
};
export const DEFAULT_SAMPLE = "https://tapik.online";

export const TONES = ["english", "taglish", "chavacano"] as const;
export type Tone = (typeof TONES)[number];
export const TONE_LABEL: Record<Tone, string> = {
  english: "Plain English",
  taglish: "English with a light Filipino touch",
  chavacano: "English with a light Chavacano greeting",
};

export type Prospect = {
  id: string;
  name: string;
  category: Category;
  email: string;
  phone: string;
  address: string;
  /** Where the business was listed (https only), or "". */
  source: string;
  status: Stage;
  subject: string;
  body: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
  sentAt?: string;
  approvedAt?: string;
  /** Resend's message id, for looking the email up in Resend. */
  resendId?: string;
  sentFrom?: string;
};

export type SenderDetails = {
  name: string;
  role: string;
  mobile: string;
  fb: string;
  /** An address on a domain verified in Resend, e.g. sales@tapik.online. */
  fromEmail: string;
  replyTo: string;
  offer: string;
  tone: Tone;
};

export const EMPTY_SENDER: SenderDetails = { name: "", role: "", mobile: "", fb: "", fromEmail: "", replyTo: "", offer: "", tone: "english" };

export type SalesOverview = {
  prospects: Prospect[];
  sender: SenderDetails;
  /** Which outside services are set up on the server. The screen explains what's missing. */
  ready: { ai: boolean; email: boolean };
};

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const validEmail = (e: string | undefined | null): boolean => EMAIL_RE.test(e ?? "");

/** Pitches link to tapik.online: the old Vercel address (from drafts written before the domain switch) is replaced. */
export function fixLinks(text: string): string {
  return text.replace(/https?:\/\/(?:www\.)?tapik\.vercel\.app/gi, "https://tapik.online").replace(/\btapik\.vercel\.app\b/gi, "tapik.online");
}

/** Stages that already reached the prospect: approving again would email them twice. */
export const CONTACTED: readonly Stage[] = ["sent", "replied", "meeting"];

export const canApprove = (p: Prospect): boolean => !!p.body.trim() && validEmail(p.email) && p.status !== "no" && !CONTACTED.includes(p.status);

/** Pitches are written in batches this size: one Claude request per prospect, run side by side. */
export const PITCH_BATCH = 4;

/** Businesses per web search. More takes longer and costs more. */
export const SEARCH_COUNTS = [5, 10] as const;

/** A business found by Claude, before it is added. */
export type BusinessDetails = Pick<Prospect, "name" | "category" | "email" | "phone" | "address" | "source">;

/**
 * A web search result. sourceSeen: its source page was among the pages the
 * search returned. emailSeen: its email is in page text Claude read.
 */
export type SearchHit = BusinessDetails & { dup: boolean; sourceSeen: boolean; emailSeen: boolean };

/** Compares business names: case, accents, spacing and punctuation don't count. */
export const nameKey = (n: string): string =>
  n
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/* ------------------------------------------------------------- schemas */

const text = (max: number) => z.string().trim().max(max);

export const prospectInput = z.object({
  name: text(120).min(1),
  category: z.enum(CATEGORIES).catch("Other"),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(200)
    .catch("")
    .transform((e) => (validEmail(e) ? e : "")),
  phone: text(40).catch(""),
  address: text(200).catch(""),
  source: z
    .string()
    .trim()
    .max(500)
    .catch("")
    .transform((s) => (/^https:\/\//.test(s) ? s : "")),
});

/** An import row: a prospect plus its pitch and stage (from the old Sales agent page). */
export const importRow = prospectInput.extend({
  status: z.enum(STAGES).catch("new"),
  subject: text(140).catch("").transform(fixLinks),
  body: text(8000).catch("").transform(fixLinks),
  notes: text(1000).catch(""),
});

export const senderInput = z.object({
  name: text(80).catch(""),
  role: text(80).catch(""),
  mobile: text(40).catch(""),
  fb: text(200).catch(""),
  fromEmail: z.string().trim().toLowerCase().max(200).refine((e) => e === "" || validEmail(e), "The sending address doesn’t look like an email."),
  replyTo: z.string().trim().toLowerCase().max(200).refine((e) => e === "" || validEmail(e), "The reply address doesn’t look like an email."),
  offer: text(300).catch(""),
  tone: z.enum(TONES).catch("english"),
});

export const prospectPatch = z
  .object({
    subject: z.string().max(140).transform(fixLinks).optional(),
    body: z.string().max(8000).transform(fixLinks).optional(),
    notes: z.string().max(1000).optional(),
    status: z.enum(STAGES).optional(),
  })
  .strict();

/* --------------------------------------------------------------- helpers */

/** Gmail's compose window, filled in. */
export function gmailUrl(p: Pick<Prospect, "email" | "subject" | "body">): string {
  const u = new URL("https://mail.google.com/mail/");
  u.searchParams.set("view", "cm");
  u.searchParams.set("fs", "1");
  u.searchParams.set("to", p.email);
  u.searchParams.set("su", p.subject);
  u.searchParams.set("body", p.body);
  return u.toString();
}

/** A CSV cell. Cells starting with = + - @ are prefixed so spreadsheets don't run them as formulas. */
export function csvCell(v: unknown): string {
  let s = String(v ?? "");
  if (/^[=+\-@]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

export function mailMergeCsv(list: Prospect[]): string {
  const rows = [["Email", "Business", "Category", "Subject", "Body"].map(csvCell).join(",")];
  for (const p of list) rows.push([p.email, p.name, p.category, p.subject, p.body].map(csvCell).join(","));
  // BOM so Excel opens the accents (Ñ, é) correctly.
  return `﻿${rows.join("\r\n")}`;
}
